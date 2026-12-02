/**
 * 句子角色判定（确定性规则，不依赖 AI）
 *
 * 角色决定镜型与参数。规则顺序即优先级，命中即返回。
 * 任何一条都不命中 → point（默认）。
 */
export type Role = 'hook' | 'point' | 'evidence' | 'contrast' | 'transition' | 'cta';

const RE = {
  cta: /关注|点赞|评论|私信|转发|收藏|订阅|加V|扫码/,
  // 段落过渡（不是序数）
  transition: /^(接下来|然后|下面|说完|再说|另外|顺便)/,
  // 序数开头 → 论点
  ordinal: /^(第[一二三四五六七八九十\d]+|首先|其次|最后)/,
  contrast: /但是|但|而是|不是.{0,12}而是|以前.{0,20}现在|过去.{0,20}如今|相比|对比/,
  percent: /百分之([一二三四五六七八九十百零两\d]+)/,
  number: /(\d+(?:\.\d+)?|[一二三四五六七八九十百千万零两]{1,4})\s*(万|亿|%|％|倍|元|块|天|年|个月|月|平|米)/,
};

export type RoleHit = { role: Role; reason: string };

export function detectRole(text: string, index: number): RoleHit {
  if (RE.cta.test(text)) return { role: 'cta', reason: '含行动号召词' };
  if (RE.transition.test(text)) return { role: 'transition', reason: '含段落过渡词' };
  if (RE.contrast.test(text)) return { role: 'contrast', reason: '含对比句式' };
  const pct = text.match(RE.percent);
  if (pct) return { role: 'evidence', reason: `含百分比「百分之${pct[1]}」` };
  const num = text.match(RE.number);
  if (num) return { role: 'evidence', reason: `含数字+单位「${num[1]}${num[2]}」` };
  // 序数开头优先于「前两句」：第一/其次/最后 是论点，不是钩子
  if (RE.ordinal.test(text)) return { role: 'point', reason: '序数开头的论点' };
  if (index <= 1) return { role: 'hook', reason: '前两句' };
  return { role: 'point', reason: '默认陈述' };
}

/** 抽出数字与单位（evidence 用） */
export function pickNumber(text: string): { value: string; suffix: string } | null {
  const pct = text.match(RE.percent);
  if (pct) return { value: pct[1], suffix: '%' };
  const m = text.match(RE.number);
  return m ? { value: m[1], suffix: m[2] } : null;
}
