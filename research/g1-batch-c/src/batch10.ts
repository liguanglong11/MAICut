/** Batch C VAL-10 test-only Batch container / Item acceptance projection. Not a production schema. */
import type { AcceptedTaskResult, TaskAttempt } from './batch-b-model';
import type { InMemoryBusinessStore } from './batch-b-store';

export type ItemId = 'A' | 'B' | 'C';
export type ExecutionState = 'NO_ATTEMPT' | 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'UNKNOWN';
export type BatchItem = { itemId: ItemId; taskId: string; kind: 'shot' | 'document'; acceptedItemResultId?: string; recoveryRecordIds: string[] };
export type DependencyDeclaration = { itemId: ItemId; dependsOn: ItemId; reason: string };
export type BatchRecord = { batchId: string; expectedItemIds: ItemId[]; items: BatchItem[]; dependencies: DependencyDeclaration[]; mappingScope: 'test-only-candidate' };
export type BatchSummary = {
  total: number; accepted: number; failed: number; pending: number; unacceptedSuccess: number;
  duplicate: number; missing: number; invalidLinks: number; affected: ItemId[];
  valid: boolean; status: 'all_accepted' | 'partial_success' | 'blocked' | 'invalid'; reasons: string[];
};

export function deriveExecutionState(store: InMemoryBusinessStore, item: BatchItem): ExecutionState {
  return store.currentAttempt(item.taskId)?.status ?? 'NO_ATTEMPT';
}

export function findAcceptedByResultId(store: InMemoryBusinessStore, resultId: string | undefined): AcceptedTaskResult | undefined {
  if (!resultId) return undefined;
  return store.snapshot().accepted.find((a) => a.resultId === resultId);
}

/** acceptedItemResultId is a pointer only: valid iff matching Task/Attempt/result/hash/QC exist. */
export function isValidAcceptedLink(store: InMemoryBusinessStore, item: BatchItem): boolean {
  if (!item.acceptedItemResultId) return false;
  const r = findAcceptedByResultId(store, item.acceptedItemResultId); if (!r) return false;
  if (r.taskId !== item.taskId) return false;
  const t = store.getTask(item.taskId); if (!t || t.status !== 'ACCEPTED' || t.acceptedResultId !== r.resultId) return false;
  const a = store.currentAttempt(item.taskId); if (!a || a.status !== 'SUCCEEDED' || a.attemptId !== r.attemptId) return false;
  if (!a.outputRef || a.outputRef.sha256 !== r.hash || r.outputRef.sha256 !== r.hash) return false;
  if (r.qc.status !== 'PASS') return false;
  return true;
}

export function deriveItemAttempts(store: InMemoryBusinessStore, item: BatchItem): TaskAttempt[] {
  return store.listAttempts(item.taskId);
}

export function validateBatchMapping(batch: BatchRecord, store: InMemoryBusinessStore): string[] {
  const errors: string[] = [];
  const expected = [...batch.expectedItemIds].sort().join(',');
  if (expected !== 'A,B,C') errors.push('EXPECTED_ITEMS_NOT_ABC');
  if (batch.mappingScope !== 'test-only-candidate') errors.push('MAPPING_SCOPE_NOT_TEST_ONLY_CANDIDATE');
  if (new Set(batch.items.map((i) => i.itemId)).size !== batch.items.length) errors.push('DUPLICATE_ITEM_ID');
  const tasks = batch.items.map((i) => i.taskId);
  if (new Set(tasks).size !== tasks.length) errors.push('ITEM_TASK_NOT_ONE_TO_ONE');
  for (const it of batch.items) {
    if (!store.getTask(it.taskId)) errors.push(`MISSING_TASK:${it.itemId}`);
  }
  const allAttempts = batch.items.flatMap((i) => deriveItemAttempts(store, i).map((a) => a.attemptId));
  if (new Set(allAttempts).size !== allAttempts.length) errors.push('ATTEMPT_SHARED_BETWEEN_ITEMS');
  const acceptedIds = batch.items.map((i) => i.acceptedItemResultId).filter(Boolean) as string[];
  if (new Set(acceptedIds).size !== acceptedIds.length) errors.push('ACCEPTED_RESULT_SHARED_BETWEEN_ITEMS');
  for (const it of batch.items) if (it.acceptedItemResultId && !isValidAcceptedLink(store, it)) errors.push(`INVALID_ACCEPTED_LINK:${it.itemId}`);
  for (const d of batch.dependencies) {
    if (!batch.items.some((i) => i.itemId === d.itemId) || !batch.items.some((i) => i.itemId === d.dependsOn)) errors.push('DEPENDENCY_UNKNOWN_ITEM');
  }
  return errors;
}

export function summarizeBatch(store: InMemoryBusinessStore, batch: BatchRecord, opts: { dependencyAmbiguity?: boolean } = {}): BatchSummary {
  const byId = new Map(batch.items.map((i) => [i.itemId, i]));
  const total = batch.expectedItemIds.length;
  const missing = batch.expectedItemIds.filter((id) => !byId.has(id)).length;
  let accepted = 0, failed = 0, pending = 0, unacceptedSuccess = 0, duplicate = 0, invalidLinks = 0;
  const seenAccepted = new Set<string>();
  const validItems = new Set<string>();
  for (const item of batch.items) {
    const st = deriveExecutionState(store, item);
    const hasRef = !!item.acceptedItemResultId;
    const good = hasRef && isValidAcceptedLink(store, item);
    if (hasRef) { if (seenAccepted.has(item.acceptedItemResultId!)) duplicate++; else seenAccepted.add(item.acceptedItemResultId!); }
    if (good) { accepted++; validItems.add(item.itemId); }
    else if (hasRef) invalidLinks++;
    if (!good && st === 'SUCCEEDED') unacceptedSuccess++;
    if (!good && st === 'FAILED') failed++;
    if (!good && (st === 'PENDING' || st === 'RUNNING' || st === 'UNKNOWN' || st === 'CANCELED' || st === 'NO_ATTEMPT')) pending++;
  }
  const affected: ItemId[] = [];
  for (const d of batch.dependencies) {
    const src = byId.get(d.dependsOn); if (!src) continue;
    if (deriveExecutionState(store, src) === 'FAILED' && !validItems.has(d.itemId)) affected.push(d.itemId);
  }
  const reasons: string[] = [];
  if (missing) reasons.push('MISSING');
  if (duplicate) reasons.push('DUPLICATE');
  if (invalidLinks) reasons.push('INVALID_LINK');
  if (opts.dependencyAmbiguity) reasons.push('DEPENDENCY_AMBIGUOUS');
  if (affected.length) reasons.push('AFFECTED_DEPENDENCY');
  const valid = reasons.length === 0;
  const status: BatchSummary['status'] = !valid ? 'invalid' : accepted === total ? 'all_accepted' : accepted > 0 ? 'partial_success' : 'blocked';
  return { total, accepted, failed, pending, unacceptedSuccess, duplicate, missing, invalidLinks, affected, valid, status, reasons };
}
