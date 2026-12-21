/**
 * 文档存储（持久化版）
 *
 * 落盘目录：`$MAICUT_DATA`（默认项目根 `data/`）
 *   data/docs/<id>.json             当前版本
 *   data/history/<id>/v<n>.json     版本快照（保留最近 20 个）
 *
 * 设计：
 *   - 写入用「临时文件 + rename」保证原子性，避免半截 JSON
 *   - 启动时懒加载全部文档；坏文件跳过并告警，不阻塞服务
 *   - 内存 Map 仍是读路径缓存，写路径同步落盘
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { applyOps, documentFingerprints, type Op } from '../ops/apply.js';
import { validateDocument, type DocumentT } from '../schema/document.js';
import { normalizeCaptionDoc } from '../captions/split.js';

export type Entry = { id: string; version: number; doc: DocumentT; updatedAt: string; name?: string };

export type PatchResult = {
  version: number;
  changedItems: string[];
  affectedRanges: Array<{ from: number; to: number }>;
  estimatedMs: number;
};

const HISTORY_KEEP = 20;

/** 撤销游标：stack 记录内容版本（v1..vN），index 指向当前内容 */
type HistState = { stack: number[]; index: number };
const docs = new Map<string, Entry>();
let seq = 0;
let loaded = false;

function dataDir(): string {
  return resolve(process.env.MAICUT_DATA ?? join(import.meta.dirname, '../..', 'data'));
}
const docsDir = () => join(dataDir(), 'docs');
const histDir = (id: string) => join(dataDir(), 'history', id);

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const dir = docsDir();
  mkdirSync(dir, { recursive: true });
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.includes('.tmp'));
  } catch {
    return;
  }
  for (const f of files) {
    try {
      const e = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Entry;
      if (!e?.id || !e?.doc) throw new Error('缺字段');
      docs.set(e.id, e);
      const n = Number(e.id.replace(/^doc_/, ''));
      if (Number.isFinite(n)) seq = Math.max(seq, n);
    } catch (err: any) {
      console.warn(`[store] 跳过损坏文档 ${f}：${err?.message ?? err}`);
    }
  }
}

function atomicWrite(file: string, data: string) {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, file);
}

function persist(entry: Entry) {
  atomicWrite(join(docsDir(), `${entry.id}.json`), JSON.stringify(entry, null, 2));
}

function histStateFile(id: string) {
  return join(histDir(id), 'stack.json');
}

function readStack(id: string): HistState {
  try {
    return JSON.parse(readFileSync(histStateFile(id), 'utf8')) as HistState;
  } catch {
    // 老文档没有 stack.json：用历史版本重建游标
    const vs = listVersions(id);
    return vs.length ? { stack: vs, index: vs.length - 1 } : { stack: [], index: -1 };
  }
}

/** 拿一个与实际历史一致的游标（防止历史被裁剪/旧文档缺游标） */
function reconcileStack(id: string, currentVersion: number): HistState {
  const vs = listVersions(id);
  const st = readStack(id);
  // stack 必须从最早版本开始；否则说明是旧文档补写的残缺游标 → 重建
  const valid = st.stack.length > 0 && st.stack.every((v) => vs.includes(v)) && st.stack[0] === vs[0];
  // 栈有效就直接用（currentVersion 可能是撤销产生的临时版本，不在历史里）
  if (valid) return { stack: st.stack, index: Math.max(0, Math.min(st.index, st.stack.length - 1)) };
  const i = vs.indexOf(currentVersion);
  return { stack: vs, index: i >= 0 ? i : Math.max(0, vs.length - 1) };
}

function writeStack(id: string, s: HistState) {
  mkdirSync(histDir(id), { recursive: true });
  atomicWrite(histStateFile(id), JSON.stringify(s));
}

function saveHistory(entry: Entry) {
  const dir = histDir(entry.id);
  mkdirSync(dir, { recursive: true });
  atomicWrite(join(dir, `v${entry.version}.json`), JSON.stringify({ version: entry.version, updatedAt: entry.updatedAt, doc: entry.doc }, null, 2));

  // 更新撤销游标：新编辑截断 redo 分支
  const st = readStack(entry.id);
  const stack = st.stack.slice(0, st.index + 1);
  if (stack[stack.length - 1] !== entry.version) stack.push(entry.version);
  writeStack(entry.id, { stack: stack.slice(-HISTORY_KEEP), index: stack.slice(-HISTORY_KEEP).length - 1 });

  // 只保留最近 N 个
  try {
    const versions = readdirSync(dir)
      .map((f) => Number((f.match(/^v(\d+)\.json$/) ?? [])[1]))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    for (const v of versions.slice(0, Math.max(0, versions.length - HISTORY_KEEP))) {
      rmSync(join(dir, `v${v}.json`), { force: true });
    }
  } catch {
    /* 清理失败不影响主流程 */
  }
}

export function createDoc(input: unknown): Entry {
  ensureLoaded();
  const doc = validateDocument(normalizeCaptionDoc(input, 12).doc);
  const id = `doc_${++seq}`;
  const entry: Entry = { id, version: 1, doc, updatedAt: new Date().toISOString(), name: `项目 ${seq}` };
  docs.set(id, entry);
  persist(entry);
  saveHistory(entry);
  return entry;
}

export function getDoc(id: string): Entry | undefined {
  ensureLoaded();
  return docs.get(id);
}

export function listDocs(): Array<{ id: string; version: number; updatedAt: string; aspect: string; shots: number; speechSegments?: number; durationSec: number; name?: string }> {
  ensureLoaded();
  return [...docs.values()].map((e) => {
    const items = e.doc.items as any[];
    // E11: ASR sentence composites (kind=talking) are speech segments, NOT visual shots.
    const structShots = Array.isArray((e.doc as any).structure?.shots) ? (e.doc as any).structure.shots.length : 0;
    const shots = structShots || items.filter((i) => i.type === 'composite' && i.kind !== 'talking').length;
    const speechSegments = items.filter((i) => i.type === 'composite' && i.kind === 'talking' && i.id !== 'lead' && i.id !== 'tail').length;
    const end = items.reduce((a, i) => Math.max(a, i.from + i.durationInFrames), 0);
    return {
      id: e.id,
      name: e.name,
      version: e.version,
      updatedAt: e.updatedAt,
      aspect: e.doc.project.aspect,
      shots,
      speechSegments,
      durationSec: +(end / e.doc.project.fps).toFixed(2),
    };
  });
}

export function listVersions(id: string): number[] {
  ensureLoaded();
  try {
    return readdirSync(histDir(id))
      .map((f) => Number((f.match(/^v(\d+)\.json$/) ?? [])[1]))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/** 脏区间：变更 item 的 [from, from+dur)，相邻/重叠合并；有转场的边界把前镜也带上 */
export function dirtyRanges(doc: DocumentT, changedIds: Set<string>): Array<{ from: number; to: number }> {
  const items = doc.items as any[];
  const spans: Array<{ from: number; to: number }> = [];

  items.forEach((it, i) => {
    if (!changedIds.has(it.id)) return;
    spans.push({ from: it.from, to: it.from + it.durationInFrames - 1 });
    if (it.transitionIn && i > 0 && items[i - 1].track === it.track) {
      const prev = items[i - 1];
      spans.push({ from: prev.from, to: prev.from + prev.durationInFrames - 1 });
    }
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
  ensureLoaded();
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

  try {
    validateDocument(applied.doc);
  } catch (e: any) {
    throw Object.assign(new Error(e.message), { code: 'INVALID_DOC', http: 422 });
  }

  const nextVersion = entry.version + 1;
  const updated: Entry = { ...entry, version: nextVersion, doc: applied.doc, updatedAt: new Date().toISOString() };
  docs.set(id, updated);
  persist(updated);
  saveHistory(updated);

  const ranges = dirtyRanges(updated.doc, new Set(applied.changedItems));
  const frames = ranges.reduce((a, r) => a + (r.to - r.from + 1), 0);
  const estimatedMs = ranges.length * 4000 + Math.round(frames * 120);

  return { version: nextVersion, changedItems: applied.changedItems, affectedRanges: ranges, estimatedMs };
}

/** 用新文档替换当前版本（时间轴命令/撤销用） */
export function replaceDoc(id: string, doc: DocumentT, opts: { history?: boolean } = {}): Entry {
  ensureLoaded();
  const entry = docs.get(id);
  if (!entry) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  const maxV = Math.max(entry.version, ...listVersions(id));
  const updated: Entry = { ...entry, version: maxV + 1, doc, updatedAt: new Date().toISOString() };
  docs.set(id, updated);
  persist(updated);
  if (opts.history !== false) saveHistory(updated);
  return updated;
}

/** 撤销：按游标回退到上一个内容版本（不写入新 history，只移动 index） */
export function undoDoc(id: string, baseVersion: number): Entry {
  ensureLoaded();
  const entry = docs.get(id);
  if (!entry) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  if (entry.version !== baseVersion) {
    throw Object.assign(new Error(`版本冲突：base=${baseVersion} 当前=${entry.version}`), { code: 'VERSION_CONFLICT', http: 409 });
  }
  const st = reconcileStack(id, entry.version);
  if (st.index <= 0) throw Object.assign(new Error('没有可撤销的步骤'), { code: 'NO_UNDO', http: 409 });
  const nextIndex = st.index - 1;
  const v = st.stack[nextIndex];
  let doc: DocumentT;
  try {
    doc = JSON.parse(readFileSync(join(histDir(id), `v${v}.json`), 'utf8')).doc;
  } catch {
    throw Object.assign(new Error(`历史版本 v${v} 读取失败`), { code: 'NO_UNDO', http: 409 });
  }
  validateDocument(doc);
  // 版本号回到被恢复的历史版本（乐观锁仍按等值校验）
  const updated: Entry = { ...entry, version: v, doc, updatedAt: new Date().toISOString() };
  docs.set(id, updated);
  persist(updated);
  writeStack(id, { ...st, index: nextIndex });
  return updated;
}

/** 读取某个历史版本的文档 */
export function getVersionDoc(id: string, version: number): { doc: DocumentT; updatedAt?: string } | null {
  ensureLoaded();
  try {
    const j = JSON.parse(readFileSync(join(histDir(id), `v${version}.json`), 'utf8'));
    return { doc: j.doc as DocumentT, updatedAt: j.updatedAt };
  } catch {
    return null;
  }
}

/** 恢复到指定历史版本（写入新版本，保留历史） */
export function restoreVersion(id: string, baseVersion: number, version: number): Entry {
  ensureLoaded();
  const entry = docs.get(id);
  if (!entry) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  if (entry.version !== baseVersion) {
    throw Object.assign(new Error(`版本冲突：base=${baseVersion} 当前=${entry.version}`), { code: 'VERSION_CONFLICT', http: 409 });
  }
  const v = getVersionDoc(id, version);
  if (!v) throw Object.assign(new Error(`版本 v${version} 不存在`), { code: 'NO_VERSION', http: 404 });
  validateDocument(v.doc);
  return replaceDoc(id, v.doc);
}

/** 重命名 */
export function renameDoc(id: string, name: string): Entry {
  ensureLoaded();
  const e = docs.get(id);
  if (!e) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  const n = String(name ?? '').trim().slice(0, 40);
  if (!n) throw Object.assign(new Error('名字不能为空'), { code: 'BAD_NAME', http: 400 });
  e.name = n;
  e.updatedAt = new Date().toISOString();
  persist(e);
  return e;
}

/** 删除文档（含历史与撤销栈） */
/* ── 回收站（2026-12-14 产品设计：防误删） ─────────────────────────────
 * 删项目原来是直接 rm（不可恢复）；现在先整份搬进 data/trash/<trashId>/：
 *   meta.json  条目摘要（原 id / 名字 / 删除时间 / 版本 / 镜头数 / 时长）
 *   doc.json   删除时的完整 Entry
 *   history/   全部版本快照（可恢复撤销链）
 * 恢复时若原 id 已被新项目占用 → 分配新 id，原 id 写进 meta 的 restoredAs 提示。
 * 临时文档（B-roll 预览用）走 `{ trash: false }`，不进回收站。
 */
export type TrashItem = {
  trashId: string;
  id: string;
  name?: string;
  deletedAt: string;
  version: number;
  shots: number;
  speechSegments?: number;
  durationSec: number;
  aspect: string;
};

const trashDir = () => join(dataDir(), 'trash');

function isSafeId(s: string): boolean {
  return /^[A-Za-z0-9_.-]+$/.test(s) && s !== '.' && s !== '..';
}

function trashSummary(e: Entry): Omit<TrashItem, 'trashId' | 'deletedAt'> {
  const items = e.doc.items as any[];
  const shots = (Array.isArray((e.doc as any).structure?.shots) ? (e.doc as any).structure.shots.length : 0) || items.filter((i) => i.type === 'composite' && i.kind !== 'talking').length;
  const speechSegments = items.filter((i) => i.type === 'composite' && i.kind === 'talking' && i.id !== 'lead' && i.id !== 'tail').length;
  const end = items.reduce((a, i) => Math.max(a, i.from + i.durationInFrames), 0);
  return {
    id: e.id,
    name: e.name,
    version: e.version,
    shots,
    speechSegments,
    durationSec: +(end / (e.doc.project.fps || 30)).toFixed(2),
    aspect: e.doc.project.aspect,
  };
}

export function listTrash(): TrashItem[] {
  const dir = trashDir();
  if (!existsSync(dir)) return [];
  const out: TrashItem[] = [];
  for (const name of readdirSync(dir)) {
    try {
      const meta = JSON.parse(readFileSync(join(dir, name, 'meta.json'), 'utf8')) as TrashItem;
      if (meta?.trashId) out.push(meta);
    } catch { /* 坏条目跳过 */ }
  }
  return out.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
}

/** 从回收站恢复；返回 { id }（id 可能与原 id 不同——被占用时分配新的） */
export function restoreTrash(trashId: string): { id: string; renamed: boolean } | null {
  ensureLoaded();
  if (!isSafeId(trashId)) return null;
  const dir = join(trashDir(), trashId);
  try {
    const entry = JSON.parse(readFileSync(join(dir, 'doc.json'), 'utf8')) as Entry;
    const oldId = entry.id;
    let newId = oldId;
    if (docs.has(newId) || existsSync(join(docsDir(), `${newId}.json`))) {
      newId = `doc_${++seq}`;
      entry.id = newId;
      if (entry.name && !/（已恢复）/.test(entry.name)) entry.name = `${entry.name}（已恢复）`;
    }
    docs.set(newId, entry);
    persist(entry);
    const h = join(dir, 'history');
    if (existsSync(h)) {
      try { cpSync(h, histDir(newId), { recursive: true }); } catch { /* 历史恢复失败不影响文档本身 */ }
    }
    rmSync(dir, { recursive: true, force: true });
    return { id: newId, renamed: newId !== oldId };
  } catch {
    return null;
  }
}

/**
 * 回收站过期清理：删除超过 N 天的条目（默认 30，`MAICUT_TRASH_KEEP_DAYS`；<=0 永不清理）。
 * 服务启动时跑一次 + 每小时一次（见 http.ts）。
 */
export function purgeExpiredTrash(maxAgeDays = Number(process.env.MAICUT_TRASH_KEEP_DAYS ?? 30)): number {
  if (!(Number.isFinite(maxAgeDays) && maxAgeDays > 0)) return 0;
  const cutoff = Date.now() - maxAgeDays * 24 * 3600 * 1000;
  let n = 0;
  for (const t of listTrash()) {
    const at = new Date(t.deletedAt).getTime();
    if (Number.isFinite(at) && at < cutoff && purgeTrash(t.trashId)) n++;
  }
  return n;
}

/** 彻底删除一条回收站记录（不可恢复） */
export function purgeTrash(trashId: string): boolean {
  if (!isSafeId(trashId)) return false;
  const dir = join(trashDir(), trashId);
  if (!existsSync(dir)) return false;
  rmSync(dir, { recursive: true, force: true });
  return true;
}

export function deleteDoc(id: string, opts: { trash?: boolean } = {}): boolean {
  ensureLoaded();
  const e = docs.get(id);
  if (!e) return false;
  if (opts.trash !== false) {
    try {
      const trashId = `${id}-${Date.now()}`;
      const dir = join(trashDir(), trashId);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'doc.json'), JSON.stringify(e, null, 2));
      const meta: TrashItem = { trashId, deletedAt: new Date().toISOString(), ...trashSummary(e) };
      writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
      if (existsSync(histDir(id))) cpSync(histDir(id), join(dir, 'history'), { recursive: true });
    } catch (err: any) {
      console.warn(`[store] 回收站写入失败，仍按原流程删除：${err?.message ?? err}`);
    }
  }
  try {
    rmSync(join(docsDir(), `${id}.json`), { force: true });
  } catch {
    /* ignore */
  }
  try {
    rmSync(histDir(id), { recursive: true, force: true });
  } catch {
    /* ignore */
  }
  docs.delete(id);
  return true;
}

export function fingerprintsOf(id: string) {
  ensureLoaded();
  const e = docs.get(id);
  return e ? documentFingerprints(e.doc) : undefined;
}

/** 测试用：清空内存并重新从磁盘加载 */
export function __resetStore() {
  docs.clear();
  seq = 0;
  loaded = false;
}
