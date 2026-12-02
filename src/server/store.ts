/**
 * 内存版文档存储（P1-1）
 *
 * 只做 P1 需要的：单进程、内存、乐观锁、指纹差、脏区间估算。
 * 持久化（SQLite/JSON）等 P1 后段再定。
 */
import { applyOps, documentFingerprints, type Op } from '../ops/apply.js';
import { validateDocument, type DocumentT } from '../schema/document.js';

export type Entry = { id: string; version: number; doc: DocumentT; updatedAt: string };

export type PatchResult = {
  version: number;
  changedItems: string[];
  affectedRanges: Array<{ from: number; to: number }>;
  estimatedMs: number;
};

const docs = new Map<string, Entry>();
let seq = 0;

export function createDoc(input: unknown): Entry {
  const doc = validateDocument(input);
  const id = `doc_${++seq}`;
  const entry: Entry = { id, version: 1, doc, updatedAt: new Date().toISOString() };
  docs.set(id, entry);
  return entry;
}

export function getDoc(id: string): Entry | undefined {
  return docs.get(id);
}

export function listDocs(): Array<{ id: string; version: number }> {
  return [...docs.values()].map((e) => ({ id: e.id, version: e.version }));
}

/** 脏区间：变更 item 的 [from, from+dur)，相邻/重叠合并；有转场的边界把前镜也带上 */
export function dirtyRanges(doc: DocumentT, changedIds: Set<string>): Array<{ from: number; to: number }> {
  const items = doc.items as any[];
  const spans: Array<{ from: number; to: number }> = [];

  items.forEach((it, i) => {
    if (!changedIds.has(it.id)) return;
    spans.push({ from: it.from, to: it.from + it.durationInFrames - 1 });
    // 该镜的入场转场：前一镜也在混合范围内
    if (it.transitionIn && i > 0 && items[i - 1].track === it.track) {
      const prev = items[i - 1];
      spans.push({ from: prev.from, to: prev.from + prev.durationInFrames - 1 });
    }
    // 下一镜的入场转场引用了本镜
    const next = items[i + 1];
    if (next?.transitionIn && next.track === it.track) {
      spans.push({ from: next.from, to: next.from + next.durationInFrames - 1 });
    }
  });

  spans.sort((a, b) => a.from - b.from);
  const merged: Array<{ from: number; to: number }> = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.from <= last.to + 1) last.to = Math.max(last.to, s.to);
    else merged.push({ ...s });
  }
  return merged;
}

export function patchDoc(id: string, baseVersion: number, ops: Op[]): PatchResult {
  const entry = docs.get(id);
  if (!entry) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  if (entry.version !== baseVersion) {
    throw Object.assign(new Error(`版本冲突：base=${baseVersion} 当前=${entry.version}`), { code: 'VERSION_CONFLICT', http: 409 });
  }

  let applied;
  try {
    applied = applyOps(entry.doc, ops);
  } catch (e: any) {
    throw Object.assign(new Error(e.message), { code: 'BAD_OP', http: 400 });
  }

  // 应用后必须通过校验；不通过不落盘
  try {
    validateDocument(applied.doc);
  } catch (e: any) {
    throw Object.assign(new Error(e.message), { code: 'INVALID_DOC', http: 422 });
  }

  const nextVersion = entry.version + 1;
  const updated: Entry = { ...entry, version: nextVersion, doc: applied.doc, updatedAt: new Date().toISOString() };
  docs.set(id, updated);

  const ranges = dirtyRanges(updated.doc, new Set(applied.changedItems));
  const frames = ranges.reduce((a, r) => a + (r.to - r.from + 1), 0);
  // 粗估：每段固定开销 4s（实测）+ 0.12s/帧
  const estimatedMs = ranges.length * 4000 + Math.round(frames * 120);

  return { version: nextVersion, changedItems: applied.changedItems, affectedRanges: ranges, estimatedMs };
}

export function fingerprintsOf(id: string) {
  const e = docs.get(id);
  return e ? documentFingerprints(e.doc) : undefined;
}
