import { describe, expect, it } from 'vitest';
import { relativeWords, splitSentences } from './sentences.js';
import { buildTalkingDocument } from './talking.js';
import { validateDocument } from '../schema/document.js';

/** 构造词：每字 0.2s，词间 0.05s，指定停顿处额外加 gap */
function words(text: string, opts: { start?: number; char?: number; gap?: number; pauses?: Record<number, number> } = {}) {
  const char = opts.char ?? 0.2;
  const gap = opts.gap ?? 0.05;
  let t = opts.start ?? 0;
  return [...text].map((ch, i) => {
    const from = t;
    const to = +(from + char).toFixed(3);
    t = to + (opts.pauses?.[i] ?? gap);
    return { w: ch, from: +from.toFixed(3), to };
  });
}

describe('句子切分', () => {
  it('强标点必断', () => {
    const s = splitSentences(words('第一句。第二句！第三句？'));
    expect(s.map((x) => x.text)).toEqual(['第一句。', '第二句！', '第三句？']);
  });

  it('长停顿必断', () => {
    const ws = [...words('前面'), ...words('后面', { start: 5 })];
    const s = splitSentences(ws, { maxGap: 0.6 });
    expect(s).toHaveLength(2);
    expect(s[1].from).toBe(5);
  });

  it('超长句在词边界强断，不切断词', () => {
    const ws = words('一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十');
    const s = splitSentences(ws, { maxChars: 10 });
    expect(s.length).toBeGreaterThan(1);
    for (const x of s) {
      expect(x.words.map((w) => w.w).join('')).toBe(x.text);
      expect(x.text.length).toBeLessThanOrEqual(11);
    }
  });

  it('句内词时间相对化后从 0 开始', () => {
    const s = splitSentences(words('甲乙丙。', { start: 3 }));
    const rel = relativeWords(s[0]);
    expect(rel[0].from).toBe(0);
    expect(rel[rel.length - 1].to).toBeGreaterThan(0);
  });
});

describe('口播 → document', () => {
  const ws = [...words('第一句话在这里。'), ...words('第二句话也说完了。', { start: 2.5 })];

  it('一句一镜 + 一句一字幕，且通过 schema 校验', () => {
    const doc = buildTalkingDocument(ws, { durationSec: 5, width: 1080, height: 1920, fps: 30 });
    expect(() => validateDocument(doc)).not.toThrow();
    const video = (doc.items as any[]).filter((i) => i.type === 'video');
    const caps = (doc.items as any[]).filter((i) => i.type === 'caption');
    expect(video).toHaveLength(2);
    expect(caps).toHaveLength(2);
  });

  it('trimIn = 句起点；时长 = 句长 × fps', () => {
    const doc = buildTalkingDocument(ws, { durationSec: 5, width: 1080, height: 1920, fps: 30 });
    const video = (doc.items as any[]).filter((i) => i.type === 'video');
    const first = splitSentences(ws)[0];
    expect(video[0].trimIn).toBeCloseTo(first.from, 2);
    expect(video[0].durationInFrames).toBe(Math.round((first.to - first.from) * 30));
  });

  it('时间轴首尾相接，无重叠', () => {
    const doc = buildTalkingDocument(ws, { durationSec: 5, width: 1080, height: 1920, fps: 30 });
    const video = (doc.items as any[]).filter((i) => i.type === 'video');
    for (let i = 1; i < video.length; i++) {
      expect(video[i].from).toBe(video[i - 1].from + video[i - 1].durationInFrames);
    }
  });

  it('字幕 cue 的词时间相对句起点', () => {
    const doc = buildTalkingDocument(ws, { durationSec: 5, width: 1080, height: 1920, fps: 30 });
    const cap = (doc.items as any[]).find((i) => i.type === 'caption');
    expect(cap.cues[0].words[0].from).toBe(0);
  });

  it('words 为空时报错', () => {
    expect(() => buildTalkingDocument([], { durationSec: 1, width: 1080, height: 1920 })).toThrow(/没有可用的句子/);
  });
});
