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
const TOPIC = /行业|业态|场景|模式|孵化器/;
const CASE = /举个例子|比如|例如/;
const TITLE = /重点讲|接下来|下面|最后讲|首先讲|着重要讲|我想讲/;
const NUM_UNIT = /(\d+(?:\.\d+)?)\s*(岁|万|亿|%|年|个|人|天|个月)/g;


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

export type PlannedChange = { shotId: string; from: string; to: string; kind: string; label: string };

export function planTalkingShots(input: any): { doc: any; changes: PlannedChange[] } {
  const doc = structuredClone(input);
  const items = doc.items ?? [];
  const caps = items.filter((i: any) => i.type === 'caption');
  const changes: PlannedChange[] = [];
  const dropCaption = (from: number) => {
    const i = doc.items.findIndex((x: any) => x.type === 'caption' && x.from === from);
    if (i >= 0) doc.items.splice(i, 1);
  };
  let converted = 0;
  let bigworded = 0;
  let overlaid = 0;
  let stats = 0;
  let titles = 0;
  for (const shot of items) {
    if (shot.type !== 'composite' || shot.kind !== 'talking') continue;
    const cap = caps.find((c: any) => c.from === shot.from);
    const text = String(cap?.cues?.[0]?.text ?? '').trim();
    if (!text || shot.durationInFrames < (doc.project?.fps ?? 30) * 1.2) continue;
    if (shot.card) continue;

    if (STRONG.test(text) && bigworded < 2) {
      shot.kind = 'bigword';
      shot.params = { lines: [{ text: text.replace(/[，。！？]$/, '') }] };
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
      shot.card = { layout: 'overlay_title', value: labelFor(text), sub: '' };
      shot.reason = 'planner:overlay-title';
      changes.push({ shotId: shot.id, from: 'talking', to: 'talking + overlay_title', kind: 'overlay_title', label: text.slice(0, 28) });
    }
  }
  return { doc, changes };
}
