/** 批量任务持久化：data/batches/<id>.json */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataRoot } from '../assets/store.js';

export type BatchItem = { docId: string; key: string; choices: any[]; group?: any; jobId?: string; status?: string; output?: string | null; error?: string };
export type BatchManifest = { id: string; createdAt: string; baseDocId?: string; total: number; items: BatchItem[]; slots?: any[]; seed?: number; groups?: any[]; priority?: number; archivedAt?: string; archiveFile?: string };

function dir(): string { const d = join(dataRoot(), 'batches'); mkdirSync(d, { recursive: true }); return d; }
export function newBatchId(): string { return `batch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }
export function saveBatch(m: BatchManifest): void { writeFileSync(join(dir(), `${m.id}.json`), JSON.stringify(m, null, 2)); }
export function getBatch(id: string): BatchManifest | null {
  const f = join(dir(), `${id}.json`);
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
}
export function listBatches(): BatchManifest[] {
  return readdirSync(dir()).filter((f) => f.endsWith('.json')).map((f) => { try { return JSON.parse(readFileSync(join(dir(), f), 'utf8')); } catch { return null; } }).filter(Boolean).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
