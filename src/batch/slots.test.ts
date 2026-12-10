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
});
