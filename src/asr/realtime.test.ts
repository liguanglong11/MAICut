import { describe, expect, it } from 'vitest';
import { normalizeWords } from './realtime.js';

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
