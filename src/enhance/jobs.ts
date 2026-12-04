/**
 * P8 批量增强后台任务（内存态，串行）。
 * 每完成一个资产就 replaceDoc 落新版本；取消后保留已完成的结果。
 */
import { randomUUID } from 'node:crypto';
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
  startedAt?: string;
  results: EnhanceResult[];
  error?: string;
  canceled?: boolean;
  createdAt: string;
  doneAt?: string;
};

const jobs = new Map<string, EnhanceJob>();
const AUDIO_OPS = new Set(['denoise', 'loudnorm', 'gate', 'deesser', 'eq']);
const VIDEO_OPS = new Set(['denoise', 'stabilize', 'sharpen']);

export function getEnhanceJob(id: string): EnhanceJob | undefined { return jobs.get(id); }
export function listEnhanceJobs(): EnhanceJob[] { return [...jobs.values()]; }
export function cancelEnhanceJob(id: string): boolean {
  const j = jobs.get(id);
  if (!j || j.status === 'done' || j.status === 'failed' || j.status === 'canceled') return false;
  j.canceled = true;
  if (j.status === 'queued') { j.status = 'canceled'; j.doneAt = new Date().toISOString(); }
  return true;
}

const LIMIT = Math.max(1, Number(process.env.ENHANCE_CONCURRENCY ?? 1));
const queue: EnhanceJob[] = [];
const payloads = new Map<string, { ids: string[]; ops: string[] }>();
let active = 0;

function pump() {
  while (active < LIMIT && queue.length) {
    const job = queue.shift()!;
    if (job.canceled) { job.status = 'canceled'; job.doneAt = new Date().toISOString(); continue; }
    const payload = payloads.get(job.id)!;
    active += 1;
    void run(job, payload.ids, payload.ops, job.replace).finally(() => { active -= 1; payloads.delete(job.id); pump(); });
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
    results: [], version: entry.version, ops: ops.map(String), replace, createdAt: new Date().toISOString(),
  };
  payloads.set(job.id, { ids, ops: ops.map(String) });
  jobs.set(job.id, job);
  queue.push(job);
  pump();
  return job;
}

async function run(job: EnhanceJob, ids: string[], ops: string[], replace: boolean) {
  if (job.canceled) { job.status = 'canceled'; job.doneAt = new Date().toISOString(); return; }
  job.status = 'processing';
  job.startedAt = new Date().toISOString();
  for (const id of ids) {
    await new Promise((r) => setImmediate(r));
    if (job.canceled) break;
    job.current = id;
    const entry = getDoc(job.docId);
    if (!entry) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '文档不存在' }); continue; }
    const asset: any = (entry.doc.assets as any)[id];
    if (!asset) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: 'asset 不存在' }); continue; }
    const use = asset.type === 'audio' ? ops.filter((o) => AUDIO_OPS.has(o)) : asset.type === 'video' ? ops.filter((o) => VIDEO_OPS.has(o)) : [];
    if (!use.length) { job.failed += 1; job.results.push({ assetId: id, ok: false, error: '没有适用该资产类型的操作' }); continue; }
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
  }
  job.current = undefined;
  job.status = job.canceled ? 'canceled' : 'done';
  job.doneAt = new Date().toISOString();
  if (!job.canceled && !job.results.length) job.status = 'failed';
  if (job.status === 'failed') job.error = '所有资产都失败';
}
