/**
 * P8 批量增强后台任务（跨进程协调）。
 *
 * 存储：data/enhance-jobs/<jobId>.json（每个任务独立文件）
 * 协调：执行前用 <jobId>.claim 原子抢占（heartbeat 15s，stale 60s 可接管）
 * 取消：任意实例写 <jobId>.cancel，执行实例在下一资产前停止，已完成版本保留。
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { getDoc, replaceDoc } from '../server/store.js';
import { validateDocument } from '../schema/document.js';
import { enhanceDocAsset } from './asset.js';

export type EnhanceResult = {
  assetId: string;
  ok: boolean;
  newAssetId?: string;
  src?: string;
  metrics?: any;
  warnings?: string[];
  error?: string;
};

export type EnhanceJob = {
  id: string;
  docId: string;
  status: 'queued' | 'processing' | 'done' | 'failed' | 'canceled';
  total: number;
  done: number;
  failed: number;
  current?: string;
  version?: number;
  ops: string[];
  replace: boolean;
  assetIds: string[];
  results: EnhanceResult[];
  error?: string;
  canceled?: boolean;
  createdAt: string;
  startedAt?: string;
  doneAt?: string;
};

const jobs = new Map<string, EnhanceJob>();
const queue: EnhanceJob[] = [];
const payloads = new Map<string, { ids: string[]; ops: string[] }>();
const heartbeats = new Map<string, NodeJS.Timeout>();
const INSTANCE = randomUUID();
const CLAIM_STALE_MS = Math.max(5000, Number(process.env.ENHANCE_CLAIM_STALE_MS ?? 60_000));
const LIMIT = Math.max(1, Number(process.env.ENHANCE_CONCURRENCY ?? 1));
let active = 0;
let retryTimer: NodeJS.Timeout | null = null;
let initialized = false;

const dir = () => join(dataRoot(), 'enhance-jobs');
const jobFile = (id: string) => join(dir(), `${id}.json`);
const claimFile = (id: string) => join(dir(), `${id}.claim`);
const cancelFile = (id: string) => join(dir(), `${id}.cancel`);
const docLockFile = (docId: string) => join(dataRoot(), 'enhance-docs', `${createHash('sha1').update(docId).digest('hex').slice(0, 16)}.lock`);
const ensureDir = () => mkdirSync(dir(), { recursive: true });

function save(job: EnhanceJob): void {
  try {
    ensureDir();
    const p = jobFile(job.id);
    const tmp = `${p}.tmp`;
    writeFileSync(tmp, JSON.stringify(job, null, 2));
    renameSync(tmp, p);
  } catch { /* 持久化失败不影响执行 */ }
}

function readJob(id: string): EnhanceJob | null {
  try {
    const p = jobFile(id);
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, 'utf8')) as EnhanceJob;
  } catch { return null; }
}

function tryClaim(job: EnhanceJob): boolean {
  ensureDir();
  const p = claimFile(job.id);
  const body = JSON.stringify({ instance: INSTANCE, pid: process.pid, heartbeatAt: new Date().toISOString() });
  try {
    writeFileSync(p, body, { flag: 'wx' });
    return true;
  } catch {
    try {
      const age = Date.now() - statSync(p).mtimeMs;
      if (age > CLAIM_STALE_MS) {
        rmSync(p, { force: true });
        writeFileSync(p, body, { flag: 'wx' });
        return true;
      }
    } catch { /* 竞态 */ }
    return false;
  }
}

function heartbeat(id: string): void {
  try { writeFileSync(claimFile(id), JSON.stringify({ instance: INSTANCE, pid: process.pid, heartbeatAt: new Date().toISOString() })); } catch { /* ignore */ }
}

function release(job: EnhanceJob): void {
  releaseDocLock(job.docId, job.id);
  const hb = heartbeats.get(job.id);
  if (hb) { clearInterval(hb); heartbeats.delete(job.id); }
  try { rmSync(claimFile(job.id), { force: true }); } catch { /* ignore */ }
  try { rmSync(cancelFile(job.id), { force: true }); } catch { /* ignore */ }
}

export function getEnhanceJob(id: string): EnhanceJob | undefined {
  return readJob(id) ?? jobs.get(id) ?? undefined;
}

export function listEnhanceJobs(): EnhanceJob[] {
  const out = new Map<string, EnhanceJob>();
  try {
    ensureDir();
    for (const f of readdirSync(dir()).filter((f) => f.endsWith('.json'))) {
      try { const j = JSON.parse(readFileSync(join(dir(), f), 'utf8')); if (j?.id) out.set(j.id, j); } catch { /* skip */ }
    }
  } catch { /* ignore */ }
  for (const j of jobs.values()) if (!out.has(j.id)) out.set(j.id, j);
  return [...out.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export function cancelEnhanceJob(id: string): boolean {
  const disk = readJob(id);
  const local = jobs.get(id);
  const j = disk ?? local;
  if (!j || ['done', 'failed', 'canceled'].includes(j.status)) return false;
  try { ensureDir(); writeFileSync(cancelFile(id), '1'); } catch { /* ignore */ }
  // 只有本实例持有该任务时才更新任务文件；否则由 owner 看到 marker 后更新
  if (local) {
    local.canceled = true;
    if (local.status === 'queued') { local.status = 'canceled'; local.doneAt = new Date().toISOString(); save(local); release(local); }
    else save(local);
  }
  return true;
}

function tryDocLock(docId: string, jobId: string): boolean {
  const p = docLockFile(docId);
  mkdirSync(join(dataRoot(), 'enhance-docs'), { recursive: true });
  const body = JSON.stringify({ instance: INSTANCE, pid: process.pid, jobId, heartbeatAt: new Date().toISOString() });
  try { writeFileSync(p, body, { flag: 'wx' }); return true; }
  catch {
    try {
      const cur = JSON.parse(readFileSync(p, 'utf8'));
      if (cur?.jobId === jobId && cur?.instance === INSTANCE) return true;
      if (Date.now() - statSync(p).mtimeMs > CLAIM_STALE_MS) { rmSync(p, { force: true }); writeFileSync(p, body, { flag: 'wx' }); return true; }
    } catch { /* race */ }
    return false;
  }
}

function heartbeatDocLock(docId: string, jobId: string): void {
  try {
    const p = docLockFile(docId);
    const cur = JSON.parse(readFileSync(p, 'utf8'));
    if (cur?.jobId === jobId && cur?.instance === INSTANCE) writeFileSync(p, JSON.stringify({ ...cur, heartbeatAt: new Date().toISOString() }));
  } catch { /* ignore */ }
}

function releaseDocLock(docId: string, jobId: string): void {
  try {
    const p = docLockFile(docId);
    const cur = JSON.parse(readFileSync(p, 'utf8'));
    if (cur?.jobId === jobId && cur?.instance === INSTANCE) rmSync(p, { force: true });
  } catch { /* ignore */ }
}

function scheduleRetry(): void {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; pump(); }, 1500);
}

function pump(): void {
  while (active < LIMIT && queue.length) {
    const job = queue.shift()!;
    if (job.canceled || ['done', 'failed', 'canceled'].includes(job.status)) continue;
    if (existsSync(cancelFile(job.id))) {
      job.status = 'canceled'; job.canceled = true; job.doneAt = job.doneAt ?? new Date().toISOString(); save(job); continue;
    }
    if (!tryClaim(job)) continue; // 其他实例持有
    if (!tryDocLock(job.docId, job.id)) {
      rmSync(claimFile(job.id), { force: true });
      queue.push(job);
      scheduleRetry();
      break; // 同一文档已有任务，等待锁释放
    }
    const payload = payloads.get(job.id) ?? { ids: job.assetIds, ops: job.ops };
    active += 1;
    void run(job, payload.ids, payload.ops, job.replace).finally(() => {
      active -= 1; release(job); payloads.delete(job.id); pump();
    });
  }
}

export function startEnhanceBatch(docId: string, assetIds: string[], ops: string[], replace: boolean, baseVersion?: number): EnhanceJob {
  const entry = getDoc(docId);
  if (!entry) throw Object.assign(new Error('文档不存在'), { code: 'DOC_NOT_FOUND', http: 404 });
  if (baseVersion != null && baseVersion !== entry.version) throw Object.assign(new Error(`版本冲突：base=${baseVersion} 当前=${entry.version}`), { code: 'VERSION_CONFLICT', http: 409 });
  const ids = [...new Set(assetIds.map(String))].filter(Boolean);
  if (!ids.length) throw Object.assign(new Error('没有要增强的资产'), { code: 'NO_ASSETS', http: 422 });
  const job: EnhanceJob = {
    id: `enj_${randomUUID()}`, docId, status: 'queued', total: ids.length, done: 0, failed: 0,
    results: [], version: entry.version, ops: ops.map(String), replace, assetIds: ids, createdAt: new Date().toISOString(),
  };
  payloads.set(job.id, { ids, ops: job.ops });
  jobs.set(job.id, job);
  save(job);
  queue.push(job);
  pump();
  return job;
}

async function run(job: EnhanceJob, ids: string[], ops: string[], replace: boolean): Promise<void> {
  if (existsSync(cancelFile(job.id))) job.canceled = true;
  if (job.canceled) { job.status = 'canceled'; job.doneAt = new Date().toISOString(); save(job); return; }
  job.status = 'processing';
  job.startedAt = job.startedAt ?? new Date().toISOString();
  save(job);
  const hb = setInterval(() => { heartbeat(job.id); heartbeatDocLock(job.docId, job.id); }, 15_000);
  heartbeats.set(job.id, hb);
  try {
    for (const id of ids) {
      await new Promise((r) => setImmediate(r));
      if (existsSync(cancelFile(job.id))) job.canceled = true;
      if (job.canceled) break;
      if (job.results.some((r) => r.assetId === id)) continue;
      job.current = id;
      const entry = getDoc(job.docId);
      if (!entry) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '文档不存在' }); save(job); continue; }
      const asset: any = (entry.doc.assets as any)[id];
      if (!asset) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: 'asset 不存在' }); save(job); continue; }
      const use = asset.type === 'audio' ? ops.filter((o) => AUDIO_OPS.has(o)) : asset.type === 'video' ? ops.filter((o) => VIDEO_OPS.has(o)) : [];
      if (!use.length) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '没有适用该资产类型的操作' }); save(job); continue; }
      try {
        const r = enhanceDocAsset(entry.doc, id, use, { replace });
        validateDocument(r.doc);
        const saved = replaceDoc(job.docId, r.doc);
        job.version = saved.version;
        job.done += 1;
        job.results.push({ assetId: id, ok: true, newAssetId: r.assetId, src: r.src, metrics: r.metrics, warnings: r.warnings });
      } catch (e: any) {
        job.failed += 1;
        job.results.push({ assetId: id, ok: false, error: String(e?.message ?? e).slice(0, 300) });
      }
      save(job);
    }
    job.current = undefined;
    job.status = job.canceled ? 'canceled' : 'done';
    if (!job.canceled && !job.results.length) job.status = 'failed';
    if (job.status === 'failed') job.error = '所有资产都失败';
    job.doneAt = new Date().toISOString();
    save(job);
  } finally {
    clearInterval(hb); heartbeats.delete(job.id);
  }
}

const AUDIO_OPS = new Set(['denoise', 'loudnorm', 'gate', 'deesser', 'eq']);
const VIDEO_OPS = new Set(['denoise', 'stabilize', 'sharpen']);

/** 启动时迁移旧 aggregate 文件并恢复未完成任务 */
export function initEnhanceJobs(): void {
  if (initialized) return;
  initialized = true;
  ensureDir();
  const legacy = join(dataRoot(), 'enhance-jobs.json');
  try {
    if (existsSync(legacy)) {
      const arr = JSON.parse(readFileSync(legacy, 'utf8'));
      for (const j of Array.isArray(arr) ? arr : []) if (j?.id) save(j);
      renameSync(legacy, `${legacy}.migrated`);
    }
  } catch { /* 损坏的旧文件忽略 */ }
  let files: string[] = [];
  try { files = readdirSync(dir()).filter((f) => f.endsWith('.json')); } catch { /* empty */ }
  for (const f of files) {
    try {
      const job = JSON.parse(readFileSync(join(dir(), f), 'utf8')) as EnhanceJob;
      if (!job?.id || !job.docId) continue;
      job.results = job.results ?? []; job.ops = job.ops ?? []; job.assetIds = job.assetIds ?? [];
      jobs.set(job.id, job);
      if (['done', 'failed', 'canceled'].includes(job.status)) { release(job); continue; }
      if (existsSync(cancelFile(job.id))) { job.status = 'canceled'; job.canceled = true; job.doneAt = job.doneAt ?? new Date().toISOString(); save(job); release(job); continue; }
      const pending = job.assetIds.filter((id) => !job.results.some((r) => r.assetId === id));
      if (!pending.length) { job.status = 'done'; job.doneAt = job.doneAt ?? new Date().toISOString(); save(job); release(job); continue; }
      job.status = 'queued'; job.current = undefined; save(job);
      payloads.set(job.id, { ids: pending, ops: job.ops });
      queue.push(job);
    } catch { /* skip corrupt */ }
  }
  pump();
}

/** 测试/诊断：清空内存任务并释放本实例 claim（不删任务文件） */
export function __resetEnhanceJobs(): void {
  for (const j of jobs.values()) release(j);
  jobs.clear(); queue.length = 0; payloads.clear(); active = 0; initialized = false;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
}
