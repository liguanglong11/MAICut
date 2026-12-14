import { describe, expect, it } from 'vitest';
import { prefetchFrames, totalFrames } from './still.js';

describe('单帧预取计划', () => {
  it('往后取 n 帧，顺序递增', () => {
    expect(prefetchFrames(10, 100, 2)).toEqual([11, 12]);
  });
  it('到片尾就截断，不越界', () => {
    expect(prefetchFrames(98, 100, 2)).toEqual([99]);
    expect(prefetchFrames(99, 100, 2)).toEqual([]);
  });
  it('n=0 不预取', () => {
    expect(prefetchFrames(10, 100, 0)).toEqual([]);
  });
  it('总帧数取 items 的最大结束帧', () => {
    expect(totalFrames({ items: [{ from: 0, durationInFrames: 30 }, { from: 60, durationInFrames: 15 }] })).toBe(75);
    expect(totalFrames({ items: [] })).toBe(0);
  });
});
