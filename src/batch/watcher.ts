/** 批量后台 watcher：轮询 job 状态，终态自动归档 manifest。 */
import { archiveBatchManifest, batchIsTerminal, batchSummary } from './archive.js';
import { listBatches, saveBatch, type BatchManifest } from './store.js';
import { getJob } from '../server/render.js';

export function syncBatch(b: BatchManifest): { batch: BatchManifest; summary: ReturnType<typeof batchSummary>; archived: boolean } {
  for (const it of b.items) {
    const j = it.jobId ? getJob(it.jobId) : undefined;
    if (!j) continue;
    it.status = j.status;
    it.output = (j as any).published ?? null;
    if (j.error) it.error = j.error;
  }
  let archived = false;
  if (batchIsTerminal(b) && !b.archivedAt) {
    try {
      b.archiveFile = archiveBatchManifest(b);
      b.archivedAt = new Date().toISOString();
      archived = true;
    } catch { /* 归档失败下次再试 */ }
  }
  saveBatch(b);
  return { batch: b, summary: batchSummary(b), archived };
}

let timer: NodeJS.Timeout | null = null;
export function startBatchWatcher(intervalMs = 5000): void {
  if (timer) return;
  timer = setInterval(() => {
    try {
      for (const b of listBatches()) {
        if (b.archivedAt) continue;
        syncBatch(b);
      }
    } catch { /* watcher 不拖垮服务 */ }
  }, intervalMs);
  timer.unref?.();
}
export function stopBatchWatcher(): void { if (timer) { clearInterval(timer); timer = null; } }
