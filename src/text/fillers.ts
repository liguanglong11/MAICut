/**
 * 去气口（字幕层，保留时间戳）
 *
 * 只从「字幕文本」里删口水词，不动时间轴：
 *   - 镜头的 from/duration 仍按原词时间算，删词不改变总时长
 *   - 剩余词保留各自的 from/to，逐词高亮不会错位
 *
 * 为什么不改音频：剪音频会改时长 → 触发全片重排，那是 P2 之后的事。
 */
import type { Word } from '../ingest/types.js';

const SINGLE = new Set(['嗯', '啊', '呃', '哦', '唉', '呀', '嘛', '欸']);
const DISCOURSE = ['就是说', '你知道吧', '对不对', '这个', '那个', '然后', '对吧', '其实', '那么', '所以说', '怎么说呢'];

export type FillerHit = { w: string; from: number; to: number; reason: string };

export type StripOptions = {
  /** 激进模式：不看停顿，见到就删（默认 false） */
  aggressive?: boolean;
  /** 判定停顿的阈值（秒），默认 0.18 */
  minGap?: number;
};

const isEndPunct = (s: string) => /[。！？；!?;]$/.test(s);

/**
 * 在词序列里删口水词。
 * 保守规则（默认）：
 *   - 单字气口：总是删
 *   - 话语标记（然后/这个/那个/就是说…）：仅在句首、或前后有明显停顿时删
 *   - 「然后」后面紧跟「才/就」时不删（作语义连接）
 */
export function stripFillers(words: Word[], opts: StripOptions = {}): { words: Word[]; removed: FillerHit[] } {
  const aggressive = opts.aggressive === true;
  const minGap = opts.minGap ?? 0.18;
  const out: Word[] = [];
  const removed: FillerHit[] = [];
  let i = 0;

  // 以「已保留的最后一个词」为参照：连续删掉气口后，下一个词仍算句首
  const gapBefore = (idx: number) => {
    const prev = out[out.length - 1];
    return prev ? words[idx].from - prev.to : 1;
  };
  const gapAfter = (idxEnd: number) => (idxEnd + 1 >= words.length ? 1 : words[idxEnd + 1].from - words[idxEnd].to);
  const atSentenceStart = () => out.length === 0 || isEndPunct(out[out.length - 1].w);

  while (i < words.length) {
    const w = words[i];

    // 1) 多字话语标记：贪心匹配（最多 4 字）
    let matched: string | null = null;
    let matchLen = 0;
    for (let len = 4; len >= 2; len--) {
      const seq = words.slice(i, i + len).map((x) => x.w).join('');
      if (DISCOURSE.includes(seq)) {
        matched = seq;
        matchLen = len;
        break;
      }
    }

    if (matched) {
      const end = i + matchLen - 1;
      const next = words[end + 1]?.w ?? '';
      const semanticThen = matched === '然后' && (next === '才' || next === '就');
      const bounded = atSentenceStart() || gapBefore(i) >= minGap || gapAfter(end) >= minGap;
      if (!semanticThen && (aggressive || bounded)) {
        for (let k = i; k <= end; k++) {
          removed.push({ w: words[k].w, from: words[k].from, to: words[k].to, reason: `话语标记「${matched}」` });
        }
        i = end + 1;
        continue;
      }
    }

    // 2) 单字气口
    if (SINGLE.has(w.w) && (aggressive || atSentenceStart() || gapBefore(i) >= minGap || gapAfter(i) >= minGap)) {
      removed.push({ w: w.w, from: w.from, to: w.to, reason: '单字气口' });
      i += 1;
      continue;
    }

    out.push(w);
    i += 1;
  }

  return { words: out, removed };
}

/** 纯文本版去气口（无时间戳场景，用于 CLI / 文案稿） */
export function stripFillersText(text: string, opts: { aggressive?: boolean } = {}): { text: string; removed: string[] } {
  const removed: string[] = [];
  const heads = [...DISCOURSE, ...SINGLE].sort((a, b) => b.length - a.length);
  const boundary = '(^|[。！？；\\n，,])';
  let cur = text;
  for (let round = 0; round < 5; round++) {
    let changed = false;
    for (const w of heads) {
      const re = new RegExp(`${boundary}\\s*${w}`, 'g');
      cur = cur.replace(re, (_m, pre) => {
        removed.push(w);
        changed = true;
        return pre;
      });
    }
    if (!changed) break;
  }
  if (opts.aggressive) {
    for (const w of heads) {
      if (cur.includes(w)) {
        removed.push(w);
        cur = cur.split(w).join('');
      }
    }
  }
  // 清掉删词留下的多余标点（开头的逗号、连续逗号）
  cur = cur
    .replace(/([，,、；;：:])([，,、；;：:])+/g, '$1')
    .replace(/^[，,、；;：:。\s]+/, '')
    .trim();
  return { text: cur, removed };
}
