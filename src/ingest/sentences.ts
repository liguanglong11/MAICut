import type { Sentence, Word } from './types.js';

const STRONG = new Set(['。', '！', '？', '；', '!', '?', ';', '\n']);
const SOFT = new Set(['，', '、', ',', '：', ':']);

export type SplitOptions = {
  /** 单句最大字数，超过在词边界强断（默认 24） */
  maxChars?: number;
  /** 词间停顿超过该秒数则断句（默认 0.6） */
  maxGap?: number;
};

/**
 * 词序列 → 句子序列。
 * 断句依据（按优先级）：
 *   1. 强标点（。！？；!?;）—— 必断
 *   2. 停顿 > maxGap —— 必断
 *   3. 软标点（，、）且当前句已超过 maxChars*0.6 —— 断
 *   4. 当前句超过 maxChars —— 在词边界强断
 */
export function splitSentences(words: Word[], opts: SplitOptions = {}): Sentence[] {
  const maxChars = opts.maxChars ?? 24;
  const maxGap = opts.maxGap ?? 0.6;

  const out: Sentence[] = [];
  let buf: Word[] = [];

  const flush = () => {
    if (!buf.length) return;
    const text = buf.map((w) => w.w).join('').trim();
    if (text) {
      out.push({ text, from: buf[0].from, to: buf[buf.length - 1].to, words: buf.slice() });
    }
    buf = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    buf.push(w);

    const chars = buf.reduce((a, x) => a + x.w.length, 0);
    const lastChar = w.w.slice(-1);
    const gap = words[i + 1] ? words[i + 1].from - w.to : 0;

    if (STRONG.has(lastChar)) {
      flush();
      continue;
    }
    if (gap > maxGap) {
      flush();
      continue;
    }
    if (SOFT.has(lastChar) && chars >= Math.floor(maxChars * 0.6)) {
      flush();
      continue;
    }
    if (chars >= maxChars) {
      flush();
    }
  }
  flush();
  return out;
}

/** 句内词时间 → 相对句起点（字幕 cue 用） */
export function relativeWords(s: Sentence): Array<{ w: string; from: number; to: number; confidence?: number }> {
  return s.words.map((w) => ({
    w: w.w,
    from: Math.max(0, +(w.from - s.from).toFixed(3)),
    to: Math.max(0.001, +(w.to - s.from).toFixed(3)),
    ...(w.confidence != null ? { confidence: w.confidence } : {}),
  }));
}
