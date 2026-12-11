/** 批量 manifest 归档到生成视频目录。 */
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_OUTPUT_DIR } from '../server/output.js';
import type { BatchManifest } from './store.js';

export function archiveBatchManifest(m: BatchManifest): string {
  mkdirSync(DEFAULT_OUTPUT_DIR, { recursive: true });
  const file = join(DEFAULT_OUTPUT_DIR, `${m.id}.json`);
  writeFileSync(file, JSON.stringify(m, null, 2));
  try { chmodSync(file, 0o644); } catch { /* NAS 可能不支持 */ }
  return file;
}

export function batchSummary(m: BatchManifest) {
  const counts: any = { total: m.items.length, done: 0, failed: 0, rendering: 0, queued: 0, pending: 0, missingOutput: 0, groups: {} as Record<string, any> };
  for (const it of m.items) {
    const gid = (it as any).group?.id ?? 'default';
    counts.groups[gid] ??= { total: 0, done: 0, failed: 0 };
    counts.groups[gid].total++;
    if (it.status === 'done') { counts.groups[gid].done++; }
    if (it.status === 'failed' || it.status === 'canceled') { counts.groups[gid].failed++; }
    if (it.status === 'done') { counts.done++; if (!it.output) counts.missingOutput++; }
    else if (it.status === 'failed' || it.status === 'canceled') counts.failed++;
    else if (it.status === 'rendering') counts.rendering++;
    else if (it.status === 'queued') counts.queued++;
    else counts.pending++;
  }
  return counts;
}

export function batchIsTerminal(m: BatchManifest): boolean {
  return m.items.length > 0 && m.items.every((x) => x.status === 'done' || x.status === 'failed' || x.status === 'canceled');
}
