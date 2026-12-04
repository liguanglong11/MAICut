import { describe, expect, it } from 'vitest';
import { attachPunctuation, mergeChunkSentences, mergeChunkWords, normalizeWords, planChunks } from './realtime.js';

describe('ASR 词时间归一', () => {
  it('过滤空词并保证单调、最小时长', () => {
    const out = normalizeWords([
      { w: '今天', from: 0, to: 0.001 },
      { w: '讲三', from: 0, to: 0.001 },
      { w: '点', from: 0.5, to: 0.9 },
      { w: '', from: 1, to: 2 },
    ] as any);
    expect(out.map((w) => w.w)).toEqual(['今天', '讲三', '点']);
    for (let i = 1; i < out.length; i++) expect(out[i].from).toBeGreaterThanOrEqual(out[i - 1].to);
    for (const w of out) expect(w.to - w.from).toBeGreaterThanOrEqual(0.05);
  });
});

describe('长音频分段', () => {
  it('≤60s 单段；>60s 按 0.5s 重叠切', () => {
    expect(planChunks(59)).toHaveLength(1);
    const p = planChunks(61);
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ start: 0, end: 60 });
    expect(p[1].start).toBeCloseTo(59.5, 3);
    expect(p[1].end).toBeCloseTo(61, 3);
  });

  it('3 分钟切成 4 段左右，末段贴尾', () => {
    const p = planChunks(180);
    expect(p.length).toBeGreaterThanOrEqual(4);
    expect(p.at(-1)!.end).toBeCloseTo(180, 3);
    for (let i = 1; i < p.length; i++) expect(p[i].start).toBeLessThan(p[i - 1].end);
  });

  it('重叠区按词中点归属前后段，不重复不丢词', () => {
    // 段1 [0,60] 含 58–60 的词；段2 [59.5,120] 从 59.5 起
    const chunks = [
      { index: 0, start: 0, end: 60, words: [
        { w: 'A', from: 58, to: 58.5 },
        { w: 'B', from: 58.6, to: 59.2 },
        { w: 'C', from: 59.6, to: 60.2 },
      ] },
      { index: 1, start: 59.5, end: 120, words: [
        { w: 'B', from: 58.6, to: 59.2 },
        { w: 'C', from: 59.6, to: 60.2 },
        { w: 'D', from: 60.4, to: 61 },
      ] },
    ];
    const merged = mergeChunkWords(chunks);
    expect(merged.map((w) => w.w)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('合并后时间单调', () => {
    const merged = mergeChunkWords([
      { index: 0, start: 0, end: 60, words: [{ w: 'x', from: 59.6, to: 60.4 }] },
      { index: 1, start: 59.5, end: 120, words: [{ w: 'x', from: 59.6, to: 60.4 }, { w: 'y', from: 60.5, to: 61 }] },
    ]);
    for (let i = 1; i < merged.length; i++) expect(merged[i].from).toBeGreaterThanOrEqual(merged[i - 1].to - 1e-6);
  });
});

describe('按句合并（跨分段）', () => {
  const sent = (id: string, from: number, to: number, text: string) => ({
    id, text, from, to, words: [{ w: text, from, to }],
  });

  it('重叠区句子只留一次，取词更全的一份', () => {
    const merged = mergeChunkSentences([
      { index: 0, start: 0, end: 60, sentences: [sent('1', 10, 12, '前半句'), sent('2', 58, 60.4, '跨段')] },
      { index: 1, start: 59.5, end: 120, sentences: [sent('2', 58, 60.4, '跨段'), sent('3', 60.6, 62, '后半句')] },
    ]);
    expect(merged.map((s) => s.from)).toEqual([10, 58, 60.6]);
  });

  it('跨分段后句界仍按时间排序', () => {
    const merged = mergeChunkSentences([
      { index: 0, start: 0, end: 60, sentences: [sent('1', 10, 12, 'A')] },
      { index: 1, start: 59.5, end: 120, sentences: [sent('2', 70, 72, 'B')] },
    ]);
    expect(merged.map((s) => s.id)).toEqual(['1', '2']);
  });
});

describe('标点回填', () => {
  it('句末标点并到最后一个词', () => {
    const w = attachPunctuation(
      [{ w: '今天', from: 0, to: 0.4 }, { w: '点', from: 0.4, to: 0.8 }],
      '完全不同的句子。',
    );
    // 文本与词完全不匹配时不瞎猜：保持原词
    expect(w.map((x) => x.w)).toEqual(['今天', '点']);
  });

  it('中文句文本的逗号/句号并到前词', () => {
    const w = attachPunctuation(
      [{ w: '大家', from: 0, to: 0.4 }, { w: '好', from: 0.4, to: 0.8 }, { w: '今天', from: 0.8, to: 1.2 }],
      '大家好，今天。',
    );
    expect(w.map((x) => x.w)).toEqual(['大家', '好，', '今天。']);
  });
});
