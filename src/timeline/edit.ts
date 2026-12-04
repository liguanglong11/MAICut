/**
 * 时间轴编辑（纯函数）
 *
 * 三个动作，全部返回新文档 + 变更 id，由调用方校验/落盘：
 *   splitAt       在某一帧把镜头（含字幕/背景）切成两段
 *   rippleDelete  波纹删除 [a,b)：区间内裁掉，后面的整体左移
 *   insertItem    在某一帧插入一段，后面的整体右移
 *
 * 口径：
 *   - 单位是帧；captions 的 cue 是秒（相对 item 起点）
 *   - 音频不切（切开后仍归第一段，避免音画错位）；UI 要提示
 *   - 操作后同轨不得重叠（validateDocument 会把关）
 */
import type { DocumentT } from '../schema/document.js';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const endOf = (it: any) => it.from + it.durationInFrames;

function byTrack(doc: DocumentT, track: string): any[] {
  return (doc.items as any[]).filter((i) => i.track === track);
}

export function uniqueId(doc: DocumentT, base: string): string {
  const ids = new Set((doc.items as any[]).map((i) => i.id));
  let n = 1;
  let id = `${base}_b`;
  while (ids.has(id)) id = `${base}_b${++n}`;
  return id;
}

/** 切分字幕：按秒切 cue，并平移后半段的词 */
export function splitCues(cues: any[], atSec: number): { left: any[]; right: any[] } {
  const left: any[] = [];
  const right: any[] = [];
  for (const c of cues) {
    const words = c.words ?? [];
    if (c.to <= atSec) left.push(c);
    else if (c.from >= atSec) {
      right.push({ ...c, from: +(c.from - atSec).toFixed(3), to: +(c.to - atSec).toFixed(3), words: words.map((w: any) => ({ ...w, from: +(w.from - atSec).toFixed(3), to: +(w.to - atSec).toFixed(3) })) });
    } else {
      const lw = words.filter((w: any) => w.to <= atSec + 1e-6);
      const rw = words.filter((w: any) => w.from >= atSec - 1e-6).map((w: any) => ({ ...w, from: +(w.from - atSec).toFixed(3), to: +(w.to - atSec).toFixed(3) }));
      // 切开后文本必须由保留的词重算，否则左右两段都会显示整句
      const ltext = lw.length ? lw.map((w: any) => w.w).join('') : undefined;
      const rtext = rw.length ? rw.map((w: any) => w.w).join('') : undefined;
      left.push({ ...c, to: +atSec.toFixed(3), ...(ltext != null ? { text: ltext } : {}), words: lw.length ? lw : undefined });
      right.push({ ...c, from: 0, to: +(c.to - atSec).toFixed(3), ...(rtext != null ? { text: rtext } : {}), words: rw.length ? rw : undefined });
    }
  }
  return { left, right };
}

/** 在 item 的局部第 localFrame 帧切开；返回新文档 */
export function splitAt(doc: DocumentT, itemId: string, localFrame: number): { doc: DocumentT; changed: string[]; newId?: string } {
  const d = clone(doc);
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type === 'audio') throw new Error('音频暂不支持切开（会破坏音画同步）');
  const dur = it.durationInFrames;
  if (!Number.isInteger(localFrame) || localFrame <= 0 || localFrame >= dur) {
    throw new Error(`切点 ${localFrame} 超出范围（1..${dur - 1}）`);
  }

  const fps = d.project.fps;
  const atSec = +(localFrame / fps).toFixed(3);
  const right: any = { ...clone(it), id: uniqueId(d, it.id), from: it.from + localFrame, durationInFrames: dur - localFrame };

  if (it.type === 'caption') {
    const { left: lc, right: rc } = splitCues(it.cues ?? [], atSec);
    it.cues = lc;
    right.cues = rc;
  }
  it.durationInFrames = localFrame;
  d.items = [...(d.items as any[]), right];

  return { doc: d, changed: [it.id, right.id], newId: right.id };
}

/** 波纹删除 [from,to) */
export function rippleDelete(doc: DocumentT, from: number, to: number): { doc: DocumentT; changed: string[]; removed: string[] } {
  if (!(to > from)) throw new Error('删除区间无效');
  const d = clone(doc);
  const len = to - from;
  const fps = d.project.fps;
  const removed: string[] = [];
  const next: any[] = [];

  for (const it of d.items as any[]) {
    const s = it.from;
    const e = endOf(it);
    if (e <= from) {
      next.push(it);
      continue;
    }
    if (s >= to) {
      next.push({ ...it, from: s - len });
      continue;
    }
    if (s >= from && e <= to) {
      removed.push(it.id);
      continue;
    }
    if (s < from && e > to) {
      // 跨整个区间：中间挖掉
      it.durationInFrames = it.durationInFrames - len;
      if (it.type === 'caption') {
        const atSec = +((from - s) / fps).toFixed(3);
        it.cues = (it.cues ?? []).map((c: any) => (c.from >= atSec ? { ...c, from: +(c.from - len / fps).toFixed(3), to: +(c.to - len / fps).toFixed(3) } : c));
      }
      next.push(it);
      continue;
    }
    if (s < from && e > from) {
      // 左半：截短
      it.durationInFrames = from - s;
      if (it.type === 'caption') {
        const atSec = +((from - s) / fps).toFixed(3);
        it.cues = (it.cues ?? []).filter((c: any) => c.from < atSec).map((c: any) => ({ ...c, to: Math.min(c.to, atSec) }));
      }
      next.push(it);
      continue;
    }
    // 右半：从 to 开始的部分保留，前移到 from
    const cut = to - s;
    it.from = from;
    it.durationInFrames = e - to;
    if (it.type === 'caption') {
      const cutSec = +(cut / fps).toFixed(3);
      it.cues = (it.cues ?? [])
        .filter((c: any) => c.to > cutSec)
        .map((c: any) => ({ ...c, from: +Math.max(0, c.from - cutSec).toFixed(3), to: +(c.to - cutSec).toFixed(3) }));
    } else if ('trimIn' in it) {
      it.trimIn = +((it.trimIn ?? 0) + cut / fps).toFixed(3);
    }
    next.push(it);
  }

  d.items = next;
  return { doc: d, changed: removed.length ? removed : [], removed };
}

/** 在 from 帧插入 item（后续右移） */
export function insertItem(doc: DocumentT, item: any, atFrame: number): { doc: DocumentT; changed: string[] } {
  const d = clone(doc);
  const dur = item.durationInFrames;
  if (!(dur > 0)) throw new Error('插入片段的 durationInFrames 必须 >0');
  for (const it of d.items as any[]) {
    if (it.from >= atFrame) it.from += dur;
  }
  const raw = String(item.id ?? 'ins');
  const id = (d.items as any[]).some((i) => i.id === raw) ? uniqueId(d, raw) : raw;
  d.items = [...(d.items as any[]), { ...item, id, from: atFrame }];
  return { doc: d, changed: [id] };
}

/** 总时长（帧） */
export function totalFrames(doc: DocumentT): number {
  return (doc.items as any[]).reduce((a, it) => Math.max(a, endOf(it)), 0);
}

/* ---------- 排序 / 复制 ---------- */

type Bundle = { shot: any; extras: any[] };

/** 把「同起点」的镜头、字幕、背景、音频归为一束 */
function bundles(doc: DocumentT): Bundle[] {
  const shots = (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  return shots.map((shot) => ({
    shot,
    extras: (doc.items as any[]).filter((i) => i.type !== 'composite' && i.from === shot.from),
  }));
}

function relayout(doc: DocumentT, order: Bundle[]): string[] {
  let cursor = 0;
  const changed: string[] = [];
  for (const b of order) {
    b.shot.from = cursor;
    changed.push(b.shot.id);
    for (const e of b.extras) {
      e.from = cursor;
      changed.push(e.id);
    }
    cursor += b.shot.durationInFrames;
  }
  return changed;
}

/** 拖拽排序：把 itemId 移到 toIndex（0 基），整束一起动 */
export function reorderShots(doc: DocumentT, itemId: string, toIndex: number): { doc: DocumentT; changed: string[] } {
  const d = clone(doc);
  const order = bundles(d);
  const from = order.findIndex((b) => b.shot.id === itemId);
  if (from < 0) throw new Error(`找不到镜头 ${itemId}`);
  const to = Math.max(0, Math.min(order.length - 1, Math.round(toIndex)));
  if (to === from) return { doc: d, changed: [] };
  const [b] = order.splice(from, 1);
  order.splice(to, 0, b);
  const changed = relayout(d, order);
  return { doc: d, changed };
}

/** 复制镜头：复制镜头+字幕+背景（不复制音频，避免声音重复），插在原镜之后 */
export function duplicateShot(doc: DocumentT, itemId: string): { doc: DocumentT; changed: string[]; newId: string } {
  const d = clone(doc);
  const b = bundles(d).find((x) => x.shot.id === itemId);
  if (!b) throw new Error(`找不到镜头 ${itemId}`);
  const dur = b.shot.durationInFrames;
  const at = b.shot.from + dur;
  const changed: string[] = [];

  // 后面的整体右移
  for (const it of d.items as any[]) {
    if (it.from >= at) it.from += dur;
  }

  const newShot = clone(b.shot);
  newShot.id = uniqueId(d, b.shot.id);
  newShot.from = at;
  (d.items as any[]).push(newShot);
  changed.push(newShot.id);

  for (const e of b.extras) {
    if (e.type === 'audio') continue;
    const ne = clone(e);
    ne.id = uniqueId(d, e.id);
    ne.from = at;
    (d.items as any[]).push(ne);
    changed.push(ne.id);
  }

  return { doc: d, changed, newId: newShot.id };
}

/* ---------- 批量 ---------- */

/** 批量波纹删除多个区间：从后往前删，避免前面的操作改变后面的坐标 */
export function batchDelete(doc: DocumentT, ranges: Array<{ from: number; to: number }>): { doc: DocumentT; removed: string[] } {
  const sorted = [...ranges].filter((r) => r.to > r.from).sort((a, b) => b.from - a.from);
  let d = doc;
  const removed: string[] = [];
  for (const r of sorted) {
    const res = rippleDelete(d, r.from, r.to);
    d = res.doc;
    removed.push(...res.removed);
  }
  return { doc: d, removed };
}

/** 批量复制多个镜头：从后往前复制，避免前面的插入改变后面的坐标 */
export function batchDuplicate(doc: DocumentT, itemIds: string[]): { doc: DocumentT; changed: string[] } {
  const d0 = clone(doc);
  const shots = (d0.items as any[]).filter((i) => i.type === 'composite');
  const ordered = [...itemIds]
    .map((id) => shots.find((s) => s.id === id))
    .filter(Boolean)
    .sort((a: any, b: any) => b.from - a.from);
  let d = d0;
  const changed: string[] = [];
  for (const s of ordered as any[]) {
    const r = duplicateShot(d, s.id);
    d = r.doc;
    changed.push(...r.changed);
  }
  return { doc: d, changed };
}
