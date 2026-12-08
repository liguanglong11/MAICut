import { normalizeCaptionDoc } from '../captions/split.js';
/**
 * 真实口播的规则排镜（源码 plan.js 的最小可执行子集）
 *
 * 不做 LLM 重排；只把源码里最稳的三类经验落到真实口播：
 *   1. 数字句 → talking 上叠 overlay_giant（保留人脸）
 *   2. 序数/步骤句 → talking 上叠 overlay_title
 *   3. "不是 A，而是 B" → 对比切镜 compare
 * 目的是让真实口播不再只有 talking/broll，而不是替代完整 plan.js。
 */
const SEQ = /第[一二三四五六七八九十百]+|首先|其次|最后/;
const NUM = /\d+(?:\.\d+)?\s*(?:岁|万|亿|%|年|个|人|天|个月)/g;
const CONTRAST = /不是(.{1,28}?)[，,]\s*而是(.{1,36})/;
const STRONG = /一定|必须|核心|关键|本质|最重要|最值钱/;
const KINETIC = /一定|必须|就是|这才是|核心|关键/;
const NEWS = /最新|刚刚|宣布|重磅|快讯|消息|正式启动/;
const FORMULA = /公式|等于|[=＝]/;
const FONT = /字体|字号|字重|排版/;
const WAVE = /波形|音频|声音|音量/;
const RHYTHM = /节奏|卡点|节拍|快慢/;
const TOPIC = /行业|业态|场景|模式|孵化器/;
const CASE = /举个例子|比如|例如/;
const TITLE = /重点讲|接下来|下面|最后讲|首先讲|着重要讲|我想讲/;
const NUM_UNIT = /(\d+(?:\.\d+)?)\s*(岁|万|亿|%|年|个|人|天|个月)/g;
const SEQ_MARK = /(第[一二三四五六七八九十百]+|首先|其次|再次|然后|最后|一是|二是|三是)[，,、：:\s]*/g;
const COUNT_LIST = /(?<!第)([二三四五六七八九十\d]+)\s*(个|点|种|方面|条)/;
const TIME_WORD = /(过去|现在|未来|早期|后来|最终|之前|之后|一开始|半年|一年|个月|春天|夏天|秋天|冬天|四季|先|再|最后)/g;
const METRIC = /(\d+(?:\.\d+)?)\s*(平方米|平|万|亿|%|年|个|人|岁|天|个月|元)/g;


function labelFor(text: string): string {
  const clauses = String(text)
    .split(/[，,。！？；;]/)
    .map((x) => x.trim())
    .map((x) => x.replace(/^(呃|啊|嗯|哦|然后|但是|尤其是|别大)+/g, '').replace(/^我现在着重要讲一下/, '').trim())
    .filter(Boolean);
  const topic = clauses.find((x) => TOPIC.test(x));
  return (topic ?? clauses[0] ?? text).slice(0, 20);
}


function topicLabel(text: string): string {
  const m = String(text).match(/([\u4e00-\u9fa5]{2,8})(行业|业态|场景|模式)/);
  const head = m ? m[1].replace(/^(呃|啊|嗯|哦|然后|但是|尤其是|着重要?讲一下|我现在着重要讲一下|别大)+/, '') : '';
  return m ? `${head}${m[2]}`.slice(0, 12) : labelFor(text).slice(0, 12);
}


function metricLabel(unit: string): string {
  if (/平方米|平/.test(unit)) return '空间';
  if (/万|亿|元/.test(unit)) return '投入';
  if (/%/.test(unit)) return '占比';
  if (/岁/.test(unit)) return '年龄';
  if (/年|个月/.test(unit)) return '周期';
  if (/人/.test(unit)) return '人数';
  if (/个/.test(unit)) return '数量';
  return '指标';
}


function cleanPoint(raw: string): string {
  return String(raw)
    .replace(/^.*第[一二三四五六七八九十百]+(?:个|点|条|方面)[，,：:\s]*/, '')
    .replace(/^[个条点，,：:\s]+/, '')
    .replace(/[呃啊嗯哦]/g, '')
    .replace(/^(然后|就是|那就是|那|这个|那个)+/g, '')
    .replace(/[。；;，,]+$/, '')
    .trim();
}

function usefulPoint(text: string): boolean {
  return cleanPoint(text).replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '').length >= 2;
}

export type PlannedChange = { shotId: string; from: string; to: string; kind: string; label: string };

export function planTalkingShots(input: any): { doc: any; changes: PlannedChange[] } {
  const doc = structuredClone(input);
  const items = doc.items ?? [];
  const caps = items.filter((i: any) => i.type === 'caption');
  const changes: PlannedChange[] = [];
  const grouped = new Set<string>();
  const pointShots: Array<{ shot: any; text: string; n: number; from: number }> = [];
  for (const shot of doc.items) {
    if (shot.type !== 'composite' || shot.kind !== 'talking' || grouped.has(shot.id)) continue;
    const cap = doc.items.find((c: any) => c.type === 'caption' && c.from === shot.from);
    const text = String(cap?.cues?.[0]?.text ?? '').trim();
    const m = text.match(/第([一二三四五六七八九十]+)(?:个|点|条|方面)/);
    if (!m) continue;
    const cn: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
    pointShots.push({ shot, text, n: cn[m[1]] ?? 99, from: shot.from });
  }
  const dropCaption = (from: number) => {
    const i = doc.items.findIndex((x: any) => x.type === 'caption' && x.from === from);
    if (i >= 0) doc.items.splice(i, 1);
  };

  // 维度/结构锚点：从锚点向两侧找第 N 点，优先于“从第一个点起算”的窗口。
  let anchorDiagram = false;
  const anchorCaps = doc.items.filter((c: any) => c.type === 'caption' && /维度|要素|结构|组成/.test(String(c.cues?.[0]?.text ?? '')));
  for (const cap of anchorCaps) {
    const anchorShot = doc.items.find((x: any) => x.type === 'composite' && x.kind === 'talking' && x.from === cap.from);
    if (!anchorShot) continue;
    const near = pointShots
      .filter((x) => Math.abs(x.from - cap.from) <= 60 * (doc.project?.fps ?? 30))
      .sort((a, b) => a.from - b.from)
      .slice(0, 4);
    if (near.length < 2) continue;
    anchorShot.kind = 'diagram';
    anchorShot.params = {
      title: '结构',
      center: '四个维度',
      nodes: near.map((x) => ({ label: cleanPoint(x.text).slice(0, 18), desc: '' })),
    };
    anchorShot.reason = 'planner:diagram-anchor';
    dropCaption(cap.from);
    changes.push({ shotId: anchorShot.id, from: 'talking', to: 'diagram', kind: 'diagram', label: `维度锚点 ×${near.length}` });
    near.forEach((x) => grouped.add(x.shot.id));
    anchorDiagram = true;
    break;
  }

  if (!anchorDiagram && pointShots.length >= 2) {
    const first = pointShots[0];
    const within = pointShots.filter((x) => x.from - first.from <= 45 * (doc.project?.fps ?? 30)).sort((a, b) => a.n - b.n).slice(0, 4);
    if (within.length >= 2) {
      const cleaned = within.map((x) => cleanPoint(x.text)).filter(usefulPoint);
      const uniq: string[] = [];
      for (const t of cleaned) if (!uniq.includes(t)) uniq.push(t);
      if (uniq.length < 2) { /* 清洗后不足两条，放弃整组转换 */ }
      else {
      const items = uniq.slice(0, 4).map((title, i) => ({ no: String(i + 1).padStart(2, '0'), title: title.slice(0, 22), desc: '' }));
      const context = doc.items
        .filter((c: any) => c.type === 'caption' && c.from >= first.from && c.from <= first.from + 45 * (doc.project?.fps ?? 30))
        .map((c: any) => String(c.cues?.[0]?.text ?? ''))
        .join(' ');
      const diagram = /维度|要素|结构|组成/.test(context);
      const reveal = !diagram && within.length >= 3;
      first.shot.kind = diagram ? 'diagram' : reveal ? 'reveal' : 'slide';
      first.shot.params = diagram
        ? { title: '结构', center: '四个维度', nodes: items.map((x) => ({ label: x.title, desc: '' })) }
        : reveal
          ? { title: '要点', items: items.map((x) => x.title), staggerSec: 0.45 }
          : { title: '要点', items };
      first.shot.reason = diagram ? 'planner:diagram-group' : reveal ? 'planner:reveal-group' : 'planner:slide-group';
      dropCaption(first.from);
      changes.push({ shotId: first.shot.id, from: 'talking', to: diagram ? 'diagram' : reveal ? 'reveal' : 'slide', kind: diagram ? 'diagram' : reveal ? 'reveal' : 'slide', label: `跨句要点 ×${within.length}` });
      within.forEach((x) => { if (x.shot.id !== first.shot.id) grouped.add(x.shot.id); });
      }
      }
    }
  // 跨句多指标：≥2 个数值 → datacard；带增长/占比语义 → chart
  const metricShots: Array<{ shot: any; text: string; value: string; unit: string; from: number }> = [];
  for (const shot of doc.items) {
    if (shot.type !== 'composite' || shot.kind !== 'talking' || grouped.has(shot.id)) continue;
    const cap = doc.items.find((c: any) => c.type === 'caption' && c.from === shot.from);
    const text = String(cap?.cues?.[0]?.text ?? '').trim();
    const ms = [...text.matchAll(METRIC)];
    for (const m of ms) metricShots.push({ shot, text, value: m[1], unit: m[2], from: shot.from });
  }
  if (metricShots.length >= 2) {
    // 找最大的 60 秒指标簇，而不是从整条片第一个数字起算（真实片前段也有 35/40 岁）。
    let best: typeof metricShots = [];
    let bestScore = 0;
    for (let i = 0; i < metricShots.length; i++) {
      const win = metricShots.filter((x) => x.from >= metricShots[i].from && x.from - metricShots[i].from <= 60 * (doc.project?.fps ?? 30)).slice(0, 4);
      const score = new Set(win.map((x) => x.shot.id)).size * 10 + win.length;
      if (score > bestScore) { best = win; bestScore = score; }
    }
    const first = best[0];
    const within = best;
    if (within.length >= 2) {
      const dataText = within.map((x) => x.text).join(' ');
      const uniqueShots = new Set(within.map((x) => x.shot.id));
      const chart = within.length >= 3 && /增长|下降|占比|比例|趋势/.test(dataText);
      if (uniqueShots.size < 2 && !chart) {
        // 单句两个数字留给 stat；只有 3 个以上且带趋势语义才强制 chart。
      } else {
      first.shot.kind = chart ? 'chart' : 'datacard';
      first.shot.params = chart
        ? { title: '数据', unit: '', series: within.map((x) => ({ label: metricLabel(x.unit), value: Number(x.value) })) }
        : { title: '关键数据', items: within.map((x) => ({ label: metricLabel(x.unit), value: x.value, unit: x.unit })) };
      first.shot.reason = chart ? 'planner:chart' : 'planner:datacard';
      dropCaption(first.from);
      changes.push({ shotId: first.shot.id, from: 'talking', to: chart ? 'chart' : 'datacard', kind: chart ? 'chart' : 'datacard', label: `多指标 ×${within.length}` });
      within.forEach((x) => { if (x.shot.id !== first.shot.id) grouped.add(x.shot.id); });
      }
    }
  }

  let converted = 0;
  let bigworded = 0;
  let overlaid = 0;
  let stats = 0;
  let titles = 0;
  let kinetics = 0;
  let news = 0;
  let formulas = 0;
  let fonts = 0;
  let waves = 0;
  let rhythms = 0;
  let slides = 0;
  let reveals = 0;
  let timelines = 0;
  for (const shot of items) {
    if (shot.type !== 'composite' || shot.kind !== 'talking' || grouped.has(shot.id)) continue;
    const cap = caps.find((c: any) => c.from === shot.from);
    const text = String(cap?.cues?.[0]?.text ?? '').trim();
    if (!text || shot.durationInFrames < (doc.project?.fps ?? 30) * 1.2) continue;
    if (shot.card) continue;

    if (news < 1 && NEWS.test(text)) {
      shot.kind = 'bignews';
      shot.params = { kicker: '快讯', title: labelFor(text).slice(0, 18), time: '' };
      shot.reason = 'planner:bignews';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'bignews', kind: 'bignews', label: text.slice(0, 28) });
      news++;
      continue;
    }

    if (kinetics < 1 && [...text].length <= 18 && KINETIC.test(text)) {
      shot.kind = 'kinetic';
      shot.params = { lines: [{ text: cleanPoint(text) }], staggerSec: 0.06 };
      shot.reason = 'planner:kinetic';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'kinetic', kind: 'kinetic', label: text.slice(0, 28) });
      kinetics++;
      continue;
    }

    if (STRONG.test(text) && bigworded < 2) {
      shot.kind = 'bigword';
      shot.params = { lines: [{ text: cleanPoint(text) }] };
      shot.reason = 'planner:bigword';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'bigword', kind: 'bigword', label: text.slice(0, 28) });
      bigworded++;
      continue;
    }

    const contrast = text.match(CONTRAST);
    if (contrast && converted < 2) {
      shot.kind = 'compare';
      shot.params = {
        left: { label: '不是', text: contrast[1].trim() },
        right: { label: '而是', text: contrast[2].trim() },
        vs: 'VS',
      };
      shot.reason = 'planner:compare';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'compare', kind: 'compare', label: text.slice(0, 28) });
      converted++;
      continue;
    }

    // 序数/步骤：至少两个标记 → slide
    if (slides < 1) {
      const marks = [...text.matchAll(SEQ_MARK)];
      if (marks.length >= 2) {
        const items: any[] = [];
        for (let k = 0; k < marks.length; k++) {
          const start = (marks[k].index ?? 0) + marks[k][0].length;
          const end = k + 1 < marks.length ? (marks[k + 1].index ?? text.length) : text.length;
          const body = cleanPoint(text.slice(start, end).replace(/[。；;]$/, ''));
          if (usefulPoint(body)) items.push({ no: String(items.length + 1).padStart(2, '0'), title: body, desc: '' });
        }
        if (items.length >= 2) {
          shot.kind = 'slide';
          shot.params = { title: labelFor(text).slice(0, 12), items };
          shot.reason = 'planner:slide';
          dropCaption(shot.from);
          changes.push({ shotId: shot.id, from: 'talking', to: 'slide', kind: 'slide', label: text.slice(0, 28) });
          slides++;
          continue;
        }
      }
    }

    // 数量词 + 顿号/分号枚举 → reveal
    if (reveals < 1 && COUNT_LIST.test(text)) {
      const body = text.replace(/^.*?[：:]/, '').replace(/[。]$/, '');
      const parts = body.split(/[、,，;；]/).map(cleanPoint).filter(usefulPoint);
      if (parts.length >= 2) {
        shot.kind = 'reveal';
        shot.params = { title: labelFor(text).slice(0, 14), items: parts.slice(0, 4), staggerSec: 0.4 };
        shot.reason = 'planner:reveal';
        dropCaption(shot.from);
        changes.push({ shotId: shot.id, from: 'talking', to: 'reveal', kind: 'reveal', label: text.slice(0, 28) });
        reveals++;
        continue;
      }
    }

    // 时间词/年份序列 → timeline
    if (timelines < 1) {
      const clauses = text.split(/[，,。；;]/).map((x) => x.trim()).filter(Boolean);
      const timed = clauses.map((c) => {
        const m = c.match(TIME_WORD) ?? c.match(/(\d{4})年?/);
        return m ? { time: m[1] ?? m[0], label: c.replace(/^(然后|再|最后|先)+/, '').replace(m[0], '').trim() || c } : null;
      }).filter(Boolean) as Array<{ time: string; label: string }>;
      if (timed.length >= 2) {
        shot.kind = 'timeline';
        shot.params = { title: cleanPoint(text).slice(0, 14), items: timed.slice(0, 4) };
        shot.reason = 'planner:timeline';
        dropCaption(shot.from);
        changes.push({ shotId: shot.id, from: 'talking', to: 'timeline', kind: 'timeline', label: text.slice(0, 28) });
        timelines++;
        continue;
      }
    }

    const nums = text.match(NUM) ?? [];
    if (stats < 1 && nums.length && text.match(NUM_UNIT)) {
      shot.kind = 'stat';
      shot.params = { title: labelFor(text).slice(0, 16), value: nums.slice(0, 2).join(' / '), suffix: '' };
      shot.reason = 'planner:stat';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'stat', kind: 'stat', label: text.slice(0, 28) });
      stats++;
      continue;
    }

    if (titles < 1 && TITLE.test(text)) {
      shot.kind = 'title';
      shot.params = { kicker: '重点', title: topicLabel(text), variant: 'bar' };
      shot.reason = 'planner:title';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'title', kind: 'title', label: text.slice(0, 28) });
      titles++;
      continue;
    }

    if (nums.length) {
      shot.card = { layout: 'overlay_giant', value: nums.slice(0, 2).join(' / '), sub: '' };
      shot.reason = 'planner:overlay-giant';
      changes.push({ shotId: shot.id, from: 'talking', to: 'talking + overlay_giant', kind: 'overlay_giant', label: text.slice(0, 28) });
      continue;
    }

    if (overlaid < 3 && TOPIC.test(text)) {
      shot.card = { layout: 'overlay_tag', value: topicLabel(text), sub: '' };
      shot.reason = 'planner:overlay-tag';
      changes.push({ shotId: shot.id, from: 'talking', to: 'talking + overlay_tag', kind: 'overlay_tag', label: text.slice(0, 28) });
      overlaid++;
      continue;
    }

    if (overlaid < 3 && CASE.test(text)) {
      shot.card = { layout: 'overlay_tag', value: '案例', sub: labelFor(text) };
      shot.reason = 'planner:overlay-tag';
      changes.push({ shotId: shot.id, from: 'talking', to: 'talking + overlay_tag', kind: 'overlay_tag', label: text.slice(0, 28) });
      overlaid++;
      continue;
    }

    if (SEQ.test(text)) {
      const v = cleanPoint(text);
      if (v.length < 2) continue;
      const short = [...v].length <= 10;
      shot.card = short
        ? { layout: 'overlay_title', value: v.slice(0, 10), sub: '' }
        : { layout: 'overlay_tag', value: v.slice(0, 14), sub: '' };
      shot.reason = short ? 'planner:overlay-title' : 'planner:overlay-tag';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: short ? 'talking + overlay_title' : 'talking + overlay_tag', kind: short ? 'overlay_title' : 'overlay_tag', label: text.slice(0, 28) });
    }

    if (formulas < 1 && FORMULA.test(text)) {
      shot.kind = 'formula';
      shot.params = { title: '公式', expression: labelFor(text).slice(0, 24), terms: [] };
      shot.reason = 'planner:formula';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'formula', kind: 'formula', label: text.slice(0, 28) });
      formulas++;
      continue;
    }

    if (fonts < 1 && FONT.test(text)) {
      shot.kind = 'fontspec';
      shot.params = { title: '字体', sample: labelFor(text).slice(0, 18), families: ['PingFang SC', 'Source Han Sans SC'] };
      shot.reason = 'planner:fontspec';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'fontspec', kind: 'fontspec', label: text.slice(0, 28) });
      fonts++;
      continue;
    }

    if (waves < 1 && WAVE.test(text)) {
      shot.kind = 'wavespec';
      shot.params = { title: '声音', bars: 36 };
      shot.reason = 'planner:wavespec';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'wavespec', kind: 'wavespec', label: text.slice(0, 28) });
      waves++;
      continue;
    }

    if (rhythms < 1 && RHYTHM.test(text)) {
      shot.kind = 'rhythm';
      shot.params = { title: '节奏', rows: [{ label: labelFor(text).slice(0, 12), beats: 4 }] };
      shot.reason = 'planner:rhythm';
      dropCaption(shot.from);
      changes.push({ shotId: shot.id, from: 'talking', to: 'rhythm', kind: 'rhythm', label: text.slice(0, 28) });
      rhythms++;
      continue;
    }

  }
  return { doc: normalizeCaptionDoc(doc, 12).doc, changes };
}
