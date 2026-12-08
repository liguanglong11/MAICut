/**
 * 去气口：按绝对时间区间删除静音，并重排 item / 字幕 / 原片入点。
 * 只处理时间轴结构；不修改源文件。
 */
import type { DocumentT } from '../schema/document.js';

export type CutRange = { start: number; end: number };

function mergeRanges(ranges: CutRange[], totalSec: number): CutRange[] {
  const rs = ranges
    .map((r) => ({ start: Math.max(0, Number(r.start)), end: Math.min(totalSec, Number(r.end)) }))
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end - r.start > 0.01)
    .sort((a, b) => a.start - b.start);
  const out: CutRange[] = [];
  for (const r of rs) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + 0.01) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

function removedBefore(ranges: CutRange[], t: number): number {
  return ranges.reduce((a, r) => a + Math.max(0, Math.min(t, r.end) - r.start), 0);
}

/** 返回 item 区间去掉静音后的存活片段（绝对秒） */
function piecesOf(start: number, end: number, ranges: CutRange[]): Array<[number, number]> {
  let cur = start;
  const out: Array<[number, number]> = [];
  for (const r of ranges) {
    if (r.end <= cur || r.start >= end) continue;
    if (r.start > cur) out.push([cur, Math.min(r.start, end)]);
    cur = Math.max(cur, r.end);
    if (cur >= end) break;
  }
  if (cur < end) out.push([cur, end]);
  return out;
}

export function removeSilence(doc: DocumentT, cutRanges: CutRange[]): { doc: DocumentT; removedSec: number; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project?.fps ?? 30;
  const totalSec = (d.items as any[]).reduce((a, it) => Math.max(a, (it.from + it.durationInFrames) / fps), 0);
  const ranges = mergeRanges(cutRanges, totalSec);
  if (!ranges.length) return { doc: d, removedSec: 0, changed: [] };
  const changed: string[] = [];
  const items: any[] = [];
  let serial = 0;
  for (const it of d.items as any[]) {
    const oldStart = it.from / fps;
    const oldEnd = (it.from + it.durationInFrames) / fps;
    const pieces = piecesOf(oldStart, oldEnd, ranges);
    if (!pieces.length) { changed.push(it.id); continue; }
    if (pieces.length === 1 && Math.abs(pieces[0][0] - oldStart) < 1e-6 && Math.abs(pieces[0][1] - oldEnd) < 1e-6) {
      const copy = JSON.parse(JSON.stringify(it));
      copy.from = Math.round((oldStart - removedBefore(ranges, oldStart)) * fps);
      const newEnd = Math.round((oldEnd - removedBefore(ranges, oldEnd)) * fps);
      copy.durationInFrames = Math.max(1, newEnd - copy.from);
      items.push(copy);
      continue;
    }
    pieces.forEach(([a, b], pi) => {
      const copy = JSON.parse(JSON.stringify(it));
      copy.id = pi === 0 ? it.id : `${it.id}_cut${++serial}`;
      const newStart = Math.round((a - removedBefore(ranges, a)) * fps);
      const newEnd = Math.round((b - removedBefore(ranges, b)) * fps);
      copy.from = newStart;
      copy.durationInFrames = Math.max(1, newEnd - newStart);
      const offset = a - oldStart;
      if (copy.type === 'composite') {
        const p = copy.params ?? {};
        if (p.sourceInSec != null) p.sourceInSec = +(Number(p.sourceInSec) + offset).toFixed(3);
        if (p.startFromSec != null) p.startFromSec = +(Number(p.startFromSec) + offset).toFixed(3);
        copy.params = p;
        copy.trimIn = +((Number(copy.trimIn ?? 0)) + offset).toFixed(3);
      } else if (copy.type === 'audio') {
        copy.trimIn = +((Number(copy.trimIn ?? 0)) + offset).toFixed(3);
      } else if (copy.type === 'caption') {
        const relA = a - oldStart;
        const relB = b - oldStart;
        copy.cues = (it.cues ?? [])
          .map((c: any) => {
            const cf = Number(c.from), ct = Number(c.to);
            const x = Math.max(cf, relA), y = Math.min(ct, relB);
            return y - x > 0.01 ? { ...c, from: +(x - relA).toFixed(3), to: +(y - relA).toFixed(3) } : null;
          })
          .filter(Boolean);
        if (!copy.cues.length) return;
      }
      items.push(copy);
      changed.push(copy.id);
    });
  }
  d.items = items;
  return { doc: d as DocumentT, removedSec: +ranges.reduce((a, r) => a + (r.end - r.start), 0).toFixed(3), changed };
}
