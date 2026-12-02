/**
 * 卡文提炼（确定性规则，不依赖 AI）
 *
 * 目标：卡片是「一句话压成的标签」，不是字幕的复制。
 * 规则顺序：
 *   1. 结论连接词之后的部分（所以/关键是/本质是…）
 *   2. 含数字的短语（百分之X → X%；中文数字 → 阿拉伯数字）
 *   3. 最后一个 3–8 字的短句；都不满足则取前 8 字（词边界）
 * 之后：去口语头、去虚词尾、截到 ≤8 字。
 */

const CONNECTORS = /(?:所以|因此|关键是|核心是|本质是|重点是|总之|简单说|换句话说)/;
const LEAD_FILLERS = /^(大家好|各位|我们|今天|其实|那么|所以|但是|然后|首先|另外)/;
const TAIL_PARTICLES = /[了的呢吧啊呀嘛]+$/;
const LEAD_VERBS = /^(先|再|然后)?(看|讲|说|给|聊|谈|问|做|搞|用|拿)/;
const PUNCT = /[。！？；，、,.!?;：:\s]+/g;

const CN_DIGIT: Record<string, string> = {
  零: '0', 一: '1', 二: '2', 两: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 十: '10',
};

/** 常见中文数字 → 阿拉伯（0–99 够用） */
export function cnToArabic(s: string): string {
  return s
    .replace(/百分之([一二三四五六七八九十百零两\d]+)/g, (_m, n) => `${cnNum(n)}%`)
    // 先处理「二十八」→「28」，再处理「三个」→「3个」
    .replace(/([一二三四五六七八九])十([一二三四五六七八九])/g, (_m, a, b) => `${CN_DIGIT[a]}${CN_DIGIT[b]}`)
    .replace(/([一二三四五六七八九])十/g, (_m, a) => `${CN_DIGIT[a]}0`)
    .replace(/十([一二三四五六七八九])/g, (_m, b) => `1${CN_DIGIT[b]}`)
    .replace(/([一二三四五六七八九十两])(个|万|亿|元|块|天|年|月|倍|平|米)/g, (_m, a, u) => `${CN_DIGIT[a]}${u}`);
}

function cnNum(n: string): string {
  if (/^\d+$/.test(n)) return n;
  if (n === '十') return '10';
  const m = n.match(/^([一二三四五六七八九])十([一二三四五六七八九])?$/);
  if (m) return `${CN_DIGIT[m[1]]}${m[2] ? CN_DIGIT[m[2]] : '0'}`;
  return n.split('').map((c) => CN_DIGIT[c] ?? c).join('');
}

export type CondenseResult = { short: string; reason: string };

export function condense(text: string, maxLen = 8): CondenseResult {
  // 标点换成哨兵，保留「句子从哪断开」的信息；最后再清掉
  const SEP = '\u0001';
  const raw = text.replace(PUNCT, SEP).replace(/^\u0001+|\u0001+$/g, '');
  const clauses = raw.split(/\u0001+/).map((x) => x.trim()).filter(Boolean);
  const clean = (x: string) => x.split(SEP).join('').replace(/\s+/g, '');

  let cand = '';
  let reason = '';

  // 1) 结论连接词之后
  const conn = raw.match(CONNECTORS);
  if (conn && conn.index != null) {
    const tail = raw.slice(conn.index + conn[0].length);
    cand = clean(tail.split(/\u0001+/)[0] ?? tail);
    reason = `取「${conn[0]}」之后`;
  }

  // 2) 含数字的短句
  if (!cand) {
    const numClause = clauses.find((c) =>
      /(\d|[一二三四五六七八九十百零两])\s*(%|％|万|亿|倍|元|块|天|年|月|个|平|米)/.test(c),
    );
    if (numClause) {
      cand = clean(numClause);
      reason = '取含数字的短句';
    }
  }

  // 3) 最后一个 3–maxLen 的短句
  if (!cand) {
    const short = [...clauses].reverse().find((c) => clean(c).length >= 3 && clean(c).length <= maxLen);
    if (short) {
      cand = clean(short);
      reason = '取最后一个短句';
    } else {
      cand = clean(clauses[0] ?? raw);
      reason = '取首句并截断';
    }
  }

  cand = cnToArabic(cand).replace(/\s+/g, '');
  while (LEAD_FILLERS.test(cand)) cand = cand.replace(LEAD_FILLERS, '');
  // 去掉「先看/再讲/给」这类动词前缀，留下名词短语（但要保证还剩 ≥3 字）
  while (LEAD_VERBS.test(cand) && cand.replace(LEAD_VERBS, '').length >= 3) cand = cand.replace(LEAD_VERBS, '');
  cand = cand.replace(TAIL_PARTICLES, '');
  if (cand.length > maxLen) cand = cand.slice(0, maxLen);
  cand = cand.replace(TAIL_PARTICLES, '');

  return { short: cand, reason };
}

/** 卡片文案与字幕的重合字数（连续重合的最大长度），用于 R8 式检查 */
export function overlapLength(a: string, b: string): number {
  if (!a || !b) return 0;
  let best = 0;
  for (let len = 1; len <= Math.min(a.length, b.length); len++) {
    for (let i = 0; i + len <= a.length; i++) {
      if (b.includes(a.slice(i, i + len))) best = Math.max(best, len);
    }
  }
  return best;
}
