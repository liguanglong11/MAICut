/** 批量槽位 helper：Look / 字体 / 去重 / B-roll 素材 */
import type { BatchSlot } from './matrix.js';

export function lookSlot(variants: Array<{ id: string; label: string; value: any }>): BatchSlot {
  return { id: 'look', label: 'Look', variants: variants.map((v) => ({ id: v.id, label: v.label, ops: [{ op: 'set', path: '/project/look', value: v.value }] })) };
}
export function fontSlot(targetPath: string, variants: Array<{ id: string; label: string; value: string }>): BatchSlot {
  return { id: 'font', label: '字体', variants: variants.map((v) => ({ id: v.id, label: v.label, ops: [{ op: 'set', path: targetPath, value: v.value }] })) };
}
export function dedupSlot(variants: Array<{ id: string; label: string; seed: number; strength?: number }>): BatchSlot {
  const used = new Set<number>();
  return {
    id: 'dedup', label: '去重',
    variants: variants.map((v, i) => {
      let seed = Math.floor(Number(v.seed) || 42) >>> 0;
      while (used.has(seed)) seed = (seed + 1) >>> 0;
      used.add(seed);
      const strength = Math.max(0.02, Math.min(0.12, Number(v.strength ?? 0.05)));
      return { id: v.id || `d${i + 1}`, label: v.label, ops: [{ op: 'set' as const, path: '/project/dedup', value: { enabled: true, seed, strength: Number(strength.toFixed(3)), mode: 'light' } }] };
    }),
  };
}
export function materialSlot(id: string, label: string, targetPath: string, assets: Array<{ id: string; label: string; url: string }>): BatchSlot {
  return {
    id, label,
    variants: assets.map((a) => ({
      id: a.id, label: a.label, assetId: a.id,
      ops: [
        { op: 'set', path: targetPath, value: { kind: 'broll', params: { src: a.url, fit: 'cover', dim: 0.3, startFromSec: 0, loop: false } } },
      ],
    })),
  };
}
