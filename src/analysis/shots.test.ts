import { describe, expect, it } from 'vitest';
import { detectFromFrames, SHOT_METHOD } from './shots.js';

describe('E14 R8 Node shot detector (pure helper)', () => {
  it('finds hard-cut spikes in a flat 3-segment synthetic frame sequence', () => {
    const n = 72, FS = 64 * 64 * 3, f = new Uint8Array(n * FS);
    f.fill(50, 0, 24 * FS); f.fill(220, 24 * FS, 48 * FS); f.fill(20, 48 * FS, 72 * FS);
    const cuts = detectFromFrames(f, n);
    expect(cuts.length).toBeGreaterThanOrEqual(2);
    expect(cuts.some((t) => Math.abs(t - 2) < 0.8)).toBe(true);
    expect(cuts.some((t) => Math.abs(t - 4) < 0.8)).toBe(true);
  });
  it('exposes the method id', () => {
    expect(SHOT_METHOD).toContain('r8-ratio');
  });
});
