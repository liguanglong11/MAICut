/**
 * P10 选择性口型：异步生成任务（内存态）。
 * 逐镜调用 provider，完成后 replaceDoc 生成新版本；失败镜头保留原人像+TTS。
 */
import { randomUUID } from 'node:crypto';
import { validateDocument, type DocumentT } from '../schema/document.js';
import { replaceDoc } from '../server/store.js';
import { generateAvatarShots, type AvatarGenDeps } from './generate.js';

export type AvatarJob = {
  id: string;
  docId: string;
  status: 'queued' | 'processing' | 'done' | 'failed' | 'canceled';
  progress: number;
  generated: number;
  failed: number;
  costUsd: number;
  warnings: string[];
  version?: number;
  error?: string;
  createdAt: string;
  doneAt?: string;
  canceled?: boolean;
};

const jobs = new Map<string, AvatarJob>();

export function getAvatarJob(id: string): AvatarJob | undefined {
  return jobs.get(id);
}
export function listAvatarJobs(): AvatarJob[] {
  return [...jobs.values()];
}
export function cancelAvatarJob(id: string): boolean {
  const j = jobs.get(id);
  if (!j || j.status === 'done' || j.status === 'failed' || j.status === 'canceled') return false;
  j.canceled = true;
  return true;
}

export type StartAvatarDeps = AvatarGenDeps;

export function startAvatarJob(docId: string, doc: DocumentT, deps: StartAvatarDeps = {}): AvatarJob {
  const id = `av_${randomUUID()}`;
  const job: AvatarJob = {
    id, docId, status: 'processing', progress: 0, generated: 0, failed: 0, costUsd: 0,
    warnings: [], createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);
  const run = async () => {
    const r = await generateAvatarShots(doc, {
      ...deps,
      onProgress: (done, total) => { job.progress = total ? done / total : 0; job.generated = done; },
      shouldCancel: () => !!job.canceled,
    });
    if (job.canceled) {
      job.status = 'canceled';
      job.warnings.push('已取消');
      job.doneAt = new Date().toISOString();
      return;
    }
    const next: any = { ...r.doc, meta: { ...(r.doc.meta ?? {}), lastEditSource: 'avatar' } };
    validateDocument(next);
    const saved = replaceDoc(docId, next);
    job.status = 'done';
    job.progress = 1;
    job.generated = r.generated;
    job.failed = r.failed;
    job.costUsd = r.costUsd;
    job.warnings = r.warnings;
    job.version = saved.version;
    job.doneAt = new Date().toISOString();
  };
  void run().catch((e: any) => {
    job.status = 'failed';
    job.error = String(e?.message ?? e).slice(0, 400);
    job.doneAt = new Date().toISOString();
  });
  return job;
}
