/**
 * 时间轴移动：拖拽音轨/字幕块改变起点
 *
 * - 不能小于 0
 * - 音频轨允许重叠（schema 已放开）
 * - composite 镜头不支持直接拖（会破坏整束结构，用排序/插入命令）
 */
import type { DocumentT } from '../schema/document.js';

export function moveItem(doc: DocumentT, itemId: string, newFrom: number): { doc: DocumentT; changed: string[]; from: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type === 'composite') throw new Error('镜头不能直接拖动，请用排序/插入');
  const from = Math.max(0, Math.round(Number(newFrom) || 0));
  it.from = from;
  return { doc: d as DocumentT, changed: [itemId], from };
}
