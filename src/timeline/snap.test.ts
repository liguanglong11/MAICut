import { describe, expect, it } from 'vitest';
import { snapFrame, shotBoundaries } from './snap.js';

describe('拖动吸附', () => {
  it('吸到最近切点', () => {
    expect(snapFrame(43, [0, 45, 90], 5).frame).toBe(45);
    expect(snapFrame(43, [0, 45, 90], 1).snapped).toBe(false);
  });
  it('取最近而非第一个', () => {
    expect(snapFrame(10, [0, 12, 30], 3).frame).toBe(12);
  });
  it('边界收集', () => {
    expect(shotBoundaries([{ from: 0, durationInFrames: 30 }, { from: 30, durationInFrames: 30 }])).toEqual([0, 30, 60]);
  });
});
