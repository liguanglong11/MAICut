/**
 * 句子形态识别（排镜用）
 *
 * 目标：镜型不该只有 bigword/stat/title——按句子「长什么样」选：
 *   数字 ≥2 个 → chart      数字 1 个 → stat
 *   不是…而是… → compare    含 =/等于/公式 → formula
 *   第一/第二… ≥2 条 → slide 首先/然后/最后 ≥2 → timeline
 *   其它 → text（走角色默认）
 *
 * 只做确定性文本规则，不调 AI；识别不出来就回退，不硬猜。
 */
import { cnToArabic } from './copy.js';

export type Shape = 'compare' | 'formula' | 'numbers' | 'stat' | 'slide' | 'timeline' | 'text';

export type NumberItem = { label: string; value: number; unit?: string };

const NUM_RE = /([一二三四五六七八九十百零两\d]+(?:\.\d+)?)\s*(%|％|万|亿|元|块|倍|个|家|天|年|月|人|平|平米|单|次)/g;
const PCT_RE = /(百分之|百分比\s*)([一二三四五六七八九十百零两\d.]+)/;
const ORDINAL_RE = /(第[一二三四五六七八九十\d]+[，,、：:]?|首先|其次|再者|最后|然后|接着)/;

const clean = (s: string) => s.replace(/[。！？；，、,.!?;：:\s]+/g, '').trim();

/** 从一句话里抽「标签 + 数值 + 单位」 */
export function parseNumbers(text: string): NumberItem[] {
  const clauses = text.split(/[，,、；;]/).map((c) => c.trim()).filter(Boolean);
  const out: NumberItem[] = [];
  const tidy = (raw: string) =>
    clean(raw)
      .replace(/^(这个|那个|其中|大约|差不多|约|占了?|是|有|为|达|仅|只)/, '')
      .replace(/[占是有为达了约]$/, '')
      .slice(-6);

  for (const c of clauses) {
    // 百分比优先
    const pm = c.match(PCT_RE);
    if (pm) {
      const value = Number(cnToArabic(pm[2]).replace(/[^\d.]/g, ''));
      if (Number.isFinite(value)) {
        out.push({ label: tidy(c.slice(0, pm.index)) || '占比', value, unit: '%' });
        continue;
      }
    }
    NUM_RE.lastIndex = 0;
    const m = NUM_RE.exec(c);
    if (!m) continue;
    // 「三个要点」这类中文数量词不算数据
    if (m[2] === '个' && /[一二三四五六七八九十两]/.test(m[1])) continue;
    const raw = cnToArabic(m[1]);
    const value = Number(raw.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(value)) continue;
    out.push({ label: tidy(c.slice(0, m.index)) || '数值', value, unit: m[2] === '％' ? '%' : m[2] });
  }
  return out;
}

/** 序数/步骤句 → 条目 */
export function parseItems(text: string): string[] {
  const clauses = text
    .split(/[，,、；;]/)
    .map((c) => c.trim())
    .filter(Boolean);
  return clauses
    .map((c) => clean(c).replace(/^(第[一二三四五六七八九十\d]+|首先|其次|再者|最后|然后|接着)/, ''))
    .filter((c) => c.length >= 2)
    .slice(0, 4);
}

export function detectShape(text: string): Shape {
  const t = text.trim();
  if (!t) return 'text';
  if (/不是[^。！？]{1,20}?而是/.test(t)) return 'compare';
  if (/[=＝]|等于|公式/.test(t)) return 'formula';

  const nums = parseNumbers(t);
  if (nums.length >= 2) return 'numbers';
  if (nums.length === 1) return 'stat';

  const ordCount = (t.match(new RegExp(ORDINAL_RE.source, 'g')) ?? []).length;
  if (/首先|然后|接着|最后|第一步|第二步/.test(t) && ordCount >= 2) return 'timeline';
  if (ordCount >= 2) return 'slide';

  return 'text';
}

export type ShapePlan =
  | { kind: 'chart'; params: Record<string, unknown>; hideCaption: boolean }
  | { kind: 'stat'; params: Record<string, unknown>; hideCaption: boolean }
  | { kind: 'compare'; params: Record<string, unknown>; hideCaption: boolean }
  | { kind: 'formula'; params: Record<string, unknown>; hideCaption: boolean }
  | { kind: 'slide'; params: Record<string, unknown>; hideCaption: boolean }
  | { kind: 'timeline'; params: Record<string, unknown>; hideCaption: boolean }
  | null;

/** 按形态生成镜型与参数（识别不了返回 null，交给角色默认） */
export function planByShape(text: string, title: string): ShapePlan {
  const shape = detectShape(text);

  if (shape === 'compare') {
    const [a, b] = text.split(/而是/);
    return {
      kind: 'compare',
      params: { left: { label: '不是', text: clean(a ?? '') }, right: { label: '而是', text: clean(b ?? '') }, vs: 'VS' },
      hideCaption: true,
    };
  }

  if (shape === 'formula') {
    return {
      kind: 'formula',
      params: { title, expression: clean(text), terms: [] },
      hideCaption: true,
    };
  }

  if (shape === 'numbers') {
    const nums = parseNumbers(text);
    const unit = nums[0].unit;
    return {
      kind: 'chart',
      params: { title, type: 'bar', series: nums.map((n) => ({ label: n.label, value: n.value })), unit },
      // 图表已经表达了数字，字幕再念一遍就是重复
      hideCaption: true,
    };
  }

  if (shape === 'stat') {
    const n = parseNumbers(text)[0];
    return {
      kind: 'stat',
      params: { title, value: n ? String(n.value) : '', suffix: n?.unit ?? '', format: 'number' },
      hideCaption: false,
    };
  }

  if (shape === 'timeline') {
    const items = parseItems(text);
    return {
      kind: 'timeline',
      params: { title, items: items.map((label, i) => ({ time: `第${i + 1}步`, label })) },
      hideCaption: true,
    };
  }

  if (shape === 'slide') {
    const items = parseItems(text);
    return {
      kind: 'slide',
      params: { title, items: items.map((t, i) => ({ no: String(i + 1).padStart(2, '0'), title: t })) },
      hideCaption: true,
    };
  }

  return null;
}
