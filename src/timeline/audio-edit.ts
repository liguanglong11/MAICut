/**
 * P4 音频轨编辑：切 / 删 / 复制（纯函数，返回新文档）。
 *
 * 口径：
 *   - 只动指定 audio item（t_voice / t_music / t_sfx 均可）
 *   - 切开时右段 trimIn += 切点秒数，保证音频内容接续
 *   - 删除/复制只在本轨做波纹移动，不改变画面/字幕时间轴
 */
import type { DocumentT } from '../schema/document.js';
import { uniqueId } from './edit.js';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function splitAudioAt(doc: DocumentT, itemId: string, localFrame: number): { doc: DocumentT; changed: string[]; newId: string } {
  const d = clone(doc);
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type !== 'audio') throw new Error('不是音频 item');
  if (!Number.isInteger(localFrame) || localFrame <= 0 || localFrame >= it.durationInFrames) {
    throw new Error(`切点 ${localFrame} 超出范围（1..${it.durationInFrames - 1}）`);
  }
  const fps = d.project.fps;
  const right: any = {
    ...clone(it),
    id: uniqueId(d, it.id),
    from: it.from + localFrame,
    durationInFrames: it.durationInFrames - localFrame,
    trimIn: +((Number(it.trimIn ?? 0) + localFrame / fps)).toFixed(3),
  };
  it.durationInFrames = localFrame;
  (d.items as any[]).push(right);
  return { doc: d, changed: [it.id, right.id], newId: right.id };
}

export function deleteAudio(doc: DocumentT, itemId: string): { doc: DocumentT; changed: string[]; removed: string[] } {
  const d = clone(doc);
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type !== 'audio') throw new Error('不是音频 item');
  const end = it.from + it.durationInFrames;
  d.items = (d.items as any[]).filter((i) => i.id !== it.id);
  for (const x of d.items as any[]) {
    if (x.track === it.track && x.from >= end) x.from = Math.max(0, x.from - it.durationInFrames);
  }
  return { doc: d, changed: [it.id], removed: [it.id] };
}

export function duplicateAudio(doc: DocumentT, itemId: string): { doc: DocumentT; changed: string[]; newId: string } {
  const d = clone(doc);
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type !== 'audio') throw new Error('不是音频 item');
  const at = it.from + it.durationInFrames;
  for (const x of d.items as any[]) {
    if (x.track === it.track && x.from >= at) x.from += it.durationInFrames;
  }
  const copy: any = { ...clone(it), id: uniqueId(d, it.id), from: at };
  (d.items as any[]).push(copy);
  return { doc: d, changed: [copy.id], newId: copy.id };
}
