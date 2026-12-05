/**
 * P8 批量增强后台任务：文件/Redis 队列、并发、文档锁、取消、跨重启。
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { getDoc, replaceDoc } from '../server/store.js';
import { validateDocument } from '../schema/document.js';
import type { EnhanceJob, EnhanceResult } from './types.js';
import { getEnhanceStore, type EnhanceStore } from './queue.js';
import { enhanceDocAsset } from './asset.js';

export type { EnhanceJob, EnhanceResult } from './types.js';

const jobs = new Map<string, EnhanceJob>();
const queue: EnhanceJob[] = [];
const payloads = new Map<string, { ids: string[]; ops: string[] }>();
const heartbeats = new Map<string, NodeJS.Timeout>();
const streamMsgs = new Map<string, string>();
const INSTANCE = randomUUID();
const LIMIT = Math.max(1, Number(process.env.ENHANCE_CONCURRENCY ?? 1));
let active = 0;
let pumping = false;
let retryTimer: NodeJS.Timeout | null = null;
let initialized = false;
const AUDIO_OPS = new Set(['denoise', 'loudnorm', 'gate', 'deesser', 'eq']);
const VIDEO_OPS = new Set(['denoise', 'stabilize', 'sharpen']);

async function store(): Promise<EnhanceStore> { return getEnhanceStore(); }

export function getEnhanceJob(id: string): EnhanceJob | undefined { return jobs.get(id); }
export async function getEnhanceJobAsync(id: string): Promise<EnhanceJob | undefined> {
  return jobs.get(id) ?? (await (await store()).get(id)) ?? undefined;
}
export function listEnhanceJobs(): EnhanceJob[] { return [...jobs.values()]; }
export async function getEnhanceQueueStats() {
  const s = await store();
  const q = (await s.stats?.()) ?? { backend: 'file' as const, streamLength: null, pending: 0 };
  const all = await listEnhanceJobsAsync();
  const counts: Record<string, number> = { queued: 0, processing: 0, done: 0, failed: 0, canceled: 0 };
  for (const j of all) counts[j.status] = (counts[j.status] ?? 0) + 1;
  return { backend: q.backend, jobs: { total: all.length, ...counts }, queue: q };
}
export async function listEnhanceJobsAsync(): Promise<EnhanceJob[]> {
  const out = new Map<string, EnhanceJob>();
  for (const j of await (await store()).list()) out.set(j.id, j);
  for (const j of jobs.values()) out.set(j.id, j); // 本实例状态更新
  return [...out.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function cancelEnhanceJobAsync(id: string): Promise<boolean> {
  const j = jobs.get(id) ?? (await (await store()).get(id));
  if (!j || ['done', 'failed', 'canceled'].includes(j.status)) return false;
  const s = await store();
  await s.cancel(id);
  const local = jobs.get(id);
  if (local) {
    local.canceled = true;
    if (local.status === 'queued') { local.status = 'canceled'; local.doneAt = new Date().toISOString(); }
    await s.save(local);
  }
  return true;
}

function scheduleRetry(): void {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; void pump(); }, 1500);
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  const s = await store();
  try {
    // Redis Stream：发现其他实例新创建的任务
    if (s.pollQueue) {
      try {
        for (const m of await s.pollQueue(INSTANCE, 20)) {
          if (streamMsgs.has(m.jobId)) continue;
          streamMsgs.set(m.jobId, m.messageId);
          if (jobs.has(m.jobId) || queue.some((j) => j.id === m.jobId)) continue;
          const job = await s.get(m.jobId);
          if (!job) { await s.ack?.(m.jobId, m.messageId); streamMsgs.delete(m.jobId); continue; }
          if (['done', 'failed', 'canceled'].includes(job.status)) { await s.ack?.(m.jobId, m.messageId); streamMsgs.delete(m.jobId); continue; }
          const pending = (job.assetIds ?? []).filter((x) => !job.results.some((r) => r.assetId === x));
          if (!pending.length) { await s.ack?.(m.jobId, m.messageId); streamMsgs.delete(m.jobId); continue; }
          job.status = 'queued'; job.current = undefined;
          jobs.set(job.id, job);
          payloads.set(job.id, { ids: pending, ops: job.ops ?? [] });
          queue.push(job);
        }
      } catch { /* stream 不可用时退回 list/queue */ }
    }
    const ackStream = async (id: string) => {
      const m = streamMsgs.get(id);
      if (m) { try { await s.ack?.(id, m); } catch { /* pending 保留 */ } streamMsgs.delete(id); }
    };
    while (active < LIMIT && queue.length) {
      const job = queue.shift()!;
      if (job.canceled || ['done', 'failed', 'canceled'].includes(job.status)) { await ackStream(job.id); continue; }
      if (await s.isCanceled(job.id)) { job.canceled = true; job.status = 'canceled'; job.doneAt = job.doneAt ?? new Date().toISOString(); await s.save(job); await ackStream(job.id); continue; }
      if (!(await s.claim(job.id, INSTANCE))) continue;
      if (!(await s.lockDoc(job.docId, job.id, INSTANCE))) {
        await s.release(job.id);
        queue.push(job);
        scheduleRetry();
        break;
      }
      const payload = payloads.get(job.id) ?? { ids: job.assetIds, ops: job.ops };
      active += 1;
      void run(job, payload.ids, payload.ops, job.replace, s).finally(async () => {
        active -= 1;
        await s.release(job.id);
        await s.unlockDoc(job.docId, job.id, INSTANCE);
        const msgId = streamMsgs.get(job.id);
        if (msgId) { try { await s.ack?.(job.id, msgId); } catch { /* 保持 pending 等待重投 */ } streamMsgs.delete(job.id); }
        payloads.delete(job.id);
        void pump();
      });
    }
  } finally {
    pumping = false;
    if (queue.length && active < LIMIT) setTimeout(() => { void pump(); }, 0);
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
  queue.push(job);
  void (async () => {
    const s = await store();
    await s.save(job);
    await s.enqueue(job.id);
    void pump();
  })().catch(() => { /* 启动失败由任务状态体现 */ });
  return job;
}

async function run(job: EnhanceJob, ids: string[], ops: string[], replace: boolean, s: EnhanceStore): Promise<void> {
  if (await s.isCanceled(job.id)) job.canceled = true;
  if (job.canceled) { job.status = 'canceled'; job.doneAt = new Date().toISOString(); await s.save(job); return; }
  job.status = 'processing';
  job.startedAt = job.startedAt ?? new Date().toISOString();
  await s.save(job);
  const hb = setInterval(() => { void s.heartbeat(job.id, INSTANCE); void s.heartbeatDoc(job.docId, job.id, INSTANCE); }, 15_000);
  heartbeats.set(job.id, hb);
  try {
    for (const id of ids) {
      await new Promise((r) => setImmediate(r));
      if (await s.isCanceled(job.id)) job.canceled = true;
      if (job.canceled) break;
      if (job.results.some((r) => r.assetId === id)) continue;
      job.current = id;
      const entry = getDoc(job.docId);
      if (!entry) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '文档不存在' }); await s.save(job); continue; }
      const asset: any = (entry.doc.assets as any)[id];
      if (!asset) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: 'asset 不存在' }); await s.save(job); continue; }
      const use = asset.type === 'audio' ? ops.filter((o) => AUDIO_OPS.has(o)) : asset.type === 'video' ? ops.filter((o) => VIDEO_OPS.has(o)) : [];
      if (!use.length) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '没有适用该资产类型的操作' }); await s.save(job); continue; }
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
      await s.save(job);
    }
    job.current = undefined;
    job.status = job.canceled ? 'canceled' : 'done';
    if (!job.canceled && !job.results.length) job.status = 'failed';
    if (job.status === 'failed') job.error = '所有资产都失败';
    job.doneAt = new Date().toISOString();
    await s.save(job);
  } finally { clearInterval(hb); heartbeats.delete(job.id); }
}

/** 启动：迁移旧 aggregate 文件，恢复未完成任务 */
export async function initEnhanceJobs(): Promise<void> {
  if (initialized) return;
  initialized = true;
  const s = await store();
  // 旧单文件格式迁移（仅文件后端）
  const legacy = join(dataRoot(), 'enhance-jobs.json');
  if (!process.env.ENHANCE_REDIS_URL && !process.env.REDIS_URL && existsSync(legacy)) {
    try {
      const arr = JSON.parse(readFileSync(legacy, 'utf8'));
      for (const j of Array.isArray(arr) ? arr : []) if (j?.id) await s.save(j);
      renameSync(legacy, `${legacy}.migrated`);
    } catch { /* ignore */ }
  }
  for (const job of await s.list()) {
    if (!job?.id || !job.docId) continue;
    job.results = job.results ?? []; job.ops = job.ops ?? []; job.assetIds = job.assetIds ?? [];
    jobs.set(job.id, job);
    if (['done', 'failed', 'canceled'].includes(job.status)) continue;
    if (await s.isCanceled(job.id)) { job.status = 'canceled'; job.canceled = true; job.doneAt = job.doneAt ?? new Date().toISOString(); await s.save(job); continue; }
    const pending = job.assetIds.filter((id) => !job.results.some((r) => r.assetId === id));
    if (!pending.length) { job.status = 'done'; job.doneAt = job.doneAt ?? new Date().toISOString(); await s.save(job); continue; }
    job.status = 'queued'; job.current = undefined; await s.save(job);
    payloads.set(job.id, { ids: pending, ops: job.ops });
    queue.push(job);
    await s.enqueue(job.id);
  }
  void pump();
}

/** 测试/诊断：清空内存任务 */
export function __resetEnhanceJobs(): void {
  for (const j of jobs.values()) { void store().then((s) => s.release(j.id)); }
  jobs.clear(); queue.length = 0; payloads.clear(); streamMsgs.clear(); active = 0; initialized = false; pumping = false;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
}
