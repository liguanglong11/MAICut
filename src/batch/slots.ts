/** 批量槽位 helper：Look / 字体 / 去重 / B-roll 素材 */
import type { BatchSlot } from './matrix.js';

export function lookSlot(variants: Array<{ id: string; label: string; value: any }>): BatchSlot {
  return { id: 'look', label: 'Look', variants: variants.map((v) => ({ id: v.id, label: v.label, ops: [{ op: 'set', path: '/project/look', value: v.value }] })) };
}
export function fontSlot(targetPath: string, variants: Array<{ id: string; label: string; value: string }>): BatchSlot {
  return { id: 'font', label: '字体', variants: variants.map((v) => ({ id: v.id, label: v.label, ops: [{ op: 'set', path: targetPath, value: v.value }] })) };
}
export function dedupSlot(variants: Array<{ id: string; label: string; seed: number; strength?: number }>): BatchSlot {
  return { id: 'dedup', label: '去重', variants: variants.map((v) => ({ id: v.id, label: v.label, ops: [{ op: 'set', path: '/project/dedup', value: { enabled: true, seed: v.seed, strength: v.strength ?? 0.05, mode: 'light' } }] })) };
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
