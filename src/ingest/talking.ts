import { createHash } from 'node:crypto';
import type { DocumentT } from '../schema/document.js';
import { relativeWords, splitSentences } from './sentences.js';
import { stripFillers } from '../text/fillers.js';
import type { Sentence, Word } from './types.js';

export type TalkingIngestOptions = {
  /** 源视频/音频（作为 asset 引用） */
  assetId?: string;
  assetPath?: string;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
  aspect?: '9:16' | '16:9' | '1:1' | '4:5';
  title?: string;
  maxChars?: number;
  /** 字幕层去气口（默认开；不动时间轴） */
  stripFillers?: boolean;
};

const hashOf = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 16);

/**
 * 口播词时间 → document（一句一镜 + 字幕轨）。
 *
 * 关键约束：
 *   - 视频镜 `trimIn` = 该句在源片里的起点，`durationInFrames` = 句长×fps
 *   - 字幕 cue 的词时间相对句起点（schema 约定：cue 用秒、相对片段）
 *   - 每镜 `reason` 记录切分依据，便于审计
 */
export function buildTalkingDocument(words: Word[], opts: TalkingIngestOptions): DocumentT {
  const fps = opts.fps ?? 30;
  const assetId = opts.assetId ?? 'src';
  const aspect = opts.aspect ?? (opts.height > opts.width ? '9:16' : '16:9');
  const sentences: Sentence[] = splitSentences(words, { maxChars: opts.maxChars });
  if (!sentences.length) throw new Error('没有可用的句子（words 为空？）');

  const videoItems: any[] = [];
  const captionItems: any[] = [];
  let cursor = 0;

  sentences.forEach((s, i) => {
    const durFrames = Math.max(1, Math.round((s.to - s.from) * fps));
    videoItems.push({
      id: `v${i + 1}`,
      type: 'video',
      track: 't_video',
      from: cursor,
      durationInFrames: durFrames,
      trimIn: +s.from.toFixed(3),
      assetId,
      fit: 'cover',
      muted: true,
      reason: `第 ${i + 1} 句（${s.to - s.from >= 0 ? ((s.to - s.from).toFixed(2) + 's') : '?'}）`,
    });
    // 字幕层去气口：只删显示文本里的口水词，from/to 仍用原句（时间轴不变）
    const cleaned = opts.stripFillers === false ? s.words : stripFillers(s.words).words;
    const capWords = cleaned.length ? cleaned : s.words;
    const capText = capWords.length ? capWords.map((w) => w.w).join('') : s.text;

    captionItems.push({
      id: `c${i + 1}`,
      type: 'caption',
      track: 't_sub',
      from: cursor,
      durationInFrames: durFrames,
      cues: [
        {
          from: 0,
          to: +Math.max(0.001, s.to - s.from).toFixed(3),
          text: capText,
          words: relativeWords({ ...s, words: capWords, text: capText }),
        },
      ],
    });
    cursor += durFrames;
  });

  return {
    version: '1.0',
    source: { type: 'talking', refId: opts.assetPath ?? assetId },
    project: {
      aspect,
      width: opts.width,
      height: opts.height,
      fps,
      background: '#000000',
      colorSpace: 'bt709',
    },
    tracks: [
      { id: 't_video', type: 'video', z: 10, hidden: false, muted: false },
      { id: 't_sub', type: 'caption', z: 40, hidden: false, muted: false },
    ],
    assets: {
      [assetId]: {
        id: assetId,
        hash: hashOf(`${opts.assetPath ?? assetId}|${opts.durationSec}|${opts.width}x${opts.height}`),
        type: 'video',
        durationSec: opts.durationSec,
        width: opts.width,
        height: opts.height,
        fps,
        orientation: opts.height > opts.width ? 'portrait' : 'landscape',
        provenance: { source: 'upload', aiGenerated: false },
      },
    },
    items: [...videoItems, ...captionItems] as any,
  } as DocumentT;
}
