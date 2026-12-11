import { describe, expect, it } from 'vitest';
import { applyOps, matrixSize, planMatrix } from './matrix.js';

const spec = {
  seed: 42,
  count: 4,
  slots: [
    { id: 'look', variants: [{ id: 'cinematic', ops: [{ op: 'set' as const, path: '/project/look', value: { lut: 'cinematic' } }] }, { id: 'clean', ops: [{ op: 'set' as const, path: '/project/look', value: { lut: 'clean' } }] }] },
    { id: 'font', variants: [{ id: 'serif', ops: [{ op: 'set' as const, path: '/items/0/params/font', value: '思源宋体 · Bold' }] }, { id: 'sans', ops: [{ op: 'set' as const, path: '/items/0/params/font', value: '思源黑体 · Bold' }] }, { id: 'smiley', ops: [{ op: 'set' as const, path: '/items/0/params/font', value: '得意黑 · Oblique' }] }] },
  ],
};

describe('素材槽位组合矩阵', () => {
  it('全组合数量', () => expect(matrixSize(spec.slots)).toBe(6));
  it('seed 固定、无重复、不超过 count', () => {
    const a = planMatrix(spec); const b = planMatrix(spec);
    expect(a.variants.map((x) => x.key)).toEqual(b.variants.map((x) => x.key));
    expect(new Set(a.variants.map((x) => x.key)).size).toBe(4);
    expect(a.variants).toHaveLength(4);
  });
  it('ops 应用与 remove', () => {
    const d = applyOps({ project: {}, items: [{ params: {} }] }, [{ op: 'set', path: '/items/0/params/font', value: 'A' }, { op: 'remove', path: '/project/look' }]);
    expect(d.items[0].params.font).toBe('A');
    expect(d.project.look).toBeUndefined();
  });

  it('group 只能选自己允许的素材', () => {
    const slots = [{ id: 'broll', variants: [
      { id: 'a', assetId: 'a', ops: [{ op: 'set' as const, path: '/items/0/params/src', value: 'a' }] },
      { id: 'b', assetId: 'b', ops: [{ op: 'set' as const, path: '/items/0/params/src', value: 'b' }] },
    ] }];
    const r = planMatrix({ slots, count: 2, seed: 1, groups: [{ id: 'A', allowedAssetIds: ['a'] }, { id: 'B', allowedAssetIds: ['b'] }] });
    expect(r.variants).toHaveLength(2);
    for (const v of r.variants) {
      expect(v.choices[0].assetId).toBe(v.group?.id === 'A' ? 'a' : 'b');
    }
  });
});
