import { describe, expect, it } from 'vitest';
import { dedupSlot, materialSlot } from './slots.js';
describe('批量槽位 helper', () => {
  it('dedup seed ops', () => {
    const s = dedupSlot([{ id: 'a', label: 'A', seed: 7 }]);
    expect(s.variants[0].ops?.[0]).toMatchObject({ op: 'set', path: '/project/dedup' });
  });
  it('material slot sets broll', () => {
    const s = materialSlot('broll', 'B-roll', '/items/2', [{ id: 'x', label: 'X', url: 'assets/broll/x.mp4' }]);
    expect(s.variants[0].ops?.[0]).toMatchObject({ op: 'set', path: '/items/2' });
  });

  it('去重 seed 自动避重，强度夹紧', () => {
    const s = dedupSlot([{ id: 'a', label: 'A', seed: 7, strength: 0.5 }, { id: 'b', label: 'B', seed: 7, strength: 0.001 }]);
    const seeds = s.variants.map((v) => (v.ops?.[0] as any).value.seed);
    expect(new Set(seeds).size).toBe(2);
    const strengths = s.variants.map((v) => (v.ops?.[0] as any).value.strength);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(0.12);
    expect(Math.min(...strengths)).toBeGreaterThanOrEqual(0.02);
  });
});
