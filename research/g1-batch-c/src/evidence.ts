/**
 * Batch C AttemptCallEvidence — test-only append-only evidence ledger.
 * No production TaskAttempt field; no production schema/interface.
 */
import { z } from 'zod';

export const CALL_CAPABILITIES = ['text', 'tts', 'asr', 'embedding', 'vision'] as const;
export const CALL_STATUSES = ['pending', 'unknown', 'succeeded', 'failed', 'canceled'] as const;
export const RECONCILIATION_RESULTS = ['not_queried', 'found_success', 'found_failure', 'in_progress', 'not_found', 'ambiguous'] as const;
export const EVIDENCE_SOURCES = ['caller', 'lookup', 'reconciliation', 'manual'] as const;

export const AttemptCallEvidenceSchema = z
  .object({
    evidenceId: z.string().min(1),
    taskId: z.string().min(1),
    attemptId: z.string().min(1),
    logicalCallId: z.string().min(1),
    capability: z.enum(CALL_CAPABILITIES),
    requestId: z.string().min(1),
    attemptIdempotencyKey: z.string().min(1),
    callStatus: z.enum(CALL_STATUSES),
    reconciliationResult: z.enum(RECONCILIATION_RESULTS),
    providerRef: z.string().optional(),
    resultEvidence: z.unknown().optional(),
    recordedAt: z.string().datetime({ offset: true }),
    source: z.enum(EVIDENCE_SOURCES),
    previousEvidenceId: z.string().optional(),
  })
  .strict();

export type AttemptCallEvidence = z.infer<typeof AttemptCallEvidenceSchema>;

export class EvidenceError extends Error {
  constructor(public readonly code: 'EVIDENCE_SCHEMA_INVALID' | 'EVIDENCE_DUPLICATE_ID' | 'EVIDENCE_REQUEST_ID_COLLISION' | 'EVIDENCE_LINK_MISMATCH' | 'EVIDENCE_INCOMPLETE', message?: string) {
    super(message ?? code);
    this.name = 'EvidenceError';
  }
}

export function attemptKey(taskId: string, attemptNo: number): string {
  return `${taskId}:${attemptNo}`;
}

export class AttemptCallEvidenceStore {
  private rows: AttemptCallEvidence[] = [];

  append(input: unknown): AttemptCallEvidence {
    const parsed = AttemptCallEvidenceSchema.safeParse(input);
    if (!parsed.success) throw new EvidenceError('EVIDENCE_SCHEMA_INVALID', parsed.error.message);
    const e = parsed.data;
    if (this.rows.some((r) => r.evidenceId === e.evidenceId)) throw new EvidenceError('EVIDENCE_DUPLICATE_ID', e.evidenceId);
    const sameRequest = this.rows.filter((r) => r.requestId === e.requestId);
    if (sameRequest.some((r) => r.logicalCallId !== e.logicalCallId || r.attemptId !== e.attemptId || r.taskId !== e.taskId)) {
      throw new EvidenceError('EVIDENCE_REQUEST_ID_COLLISION', e.requestId);
    }
    const sameCall = this.rows.filter((r) => r.logicalCallId === e.logicalCallId);
    if (sameCall.some((r) => r.requestId !== e.requestId || r.attemptId !== e.attemptId || r.taskId !== e.taskId)) {
      throw new EvidenceError('EVIDENCE_LINK_MISMATCH', e.logicalCallId);
    }
    const frozen = Object.freeze(structuredClone(e));
    this.rows.push(frozen);
    return frozen;
  }

  byAttempt(attemptId: string): AttemptCallEvidence[] {
    return this.rows.filter((r) => r.attemptId === attemptId).map((r) => structuredClone(r));
  }

  byRequestId(requestId: string): AttemptCallEvidence[] {
    return this.rows.filter((r) => r.requestId === requestId).map((r) => structuredClone(r));
  }

  byLogicalCall(logicalCallId: string): AttemptCallEvidence[] {
    return this.rows.filter((r) => r.logicalCallId === logicalCallId).map((r) => structuredClone(r));
  }

  logicalCallIdsForRequest(requestId: string): string[] {
    return [...new Set(this.rows.filter((r) => r.requestId === requestId).map((r) => r.logicalCallId))];
  }

  snapshot(): AttemptCallEvidence[] {
    return this.rows.map((r) => structuredClone(r));
  }

  static fromSnapshot(rows: AttemptCallEvidence[]): AttemptCallEvidenceStore {
    const s = new AttemptCallEvidenceStore();
    for (const r of rows) s.rows.push(Object.freeze(structuredClone(r)));
    return s;
  }
}

/** Ensure every expected logical call has evidence and no extra/mismatched call appears. */
export function assertEvidenceCoverage(
  store: AttemptCallEvidenceStore,
  attemptId: string,
  expected: { logicalCallId: string; requestId: string }[],
): boolean {
  const rows = store.byAttempt(attemptId);
  if (rows.length === 0) throw new EvidenceError('EVIDENCE_INCOMPLETE', 'no evidence for attempt');
  for (const x of expected) {
    const byCall = rows.filter((r) => r.logicalCallId === x.logicalCallId);
    if (byCall.length === 0 || byCall.some((r) => r.requestId !== x.requestId)) throw new EvidenceError('EVIDENCE_INCOMPLETE', `missing ${x.logicalCallId}`);
  }
  const actualCalls = new Set(rows.map((r) => r.logicalCallId));
  if (actualCalls.size !== expected.length) throw new EvidenceError('EVIDENCE_INCOMPLETE', 'extra or missing logical calls');
  return true;
}
