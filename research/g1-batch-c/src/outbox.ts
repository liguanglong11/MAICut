/**
 * Batch C VAL-07 test-only outbox/reference model.
 * Not production code; not an approved schema; no external/real queue.
 */
import { createHash } from 'node:crypto';
import type { TaskAttempt } from './batch-b-model';
import { InMemoryBusinessStore } from './batch-b-store';

export type DeliveryHint = { taskId: string; attemptNo: number; dedupeKey: string };
export type OutboxState = 'PENDING' | 'CLAIMED';
export type OutboxRecord = {
  outboxId: string;
  taskId: string;
  attemptNo: number;
  attemptId: string;
  dedupeKey: string;
  contextHash: string;
  state: OutboxState;
  createdAt: string;
  relayCount: number;
  claimedAt?: string;
  claimedBy?: string;
};
export type OutboxSnapshot = { records: OutboxRecord[]; queue: DeliveryHint[]; nextId: number };

export class OutboxError extends Error {
  constructor(public readonly code: 'OUTBOX_IDEMPOTENCY_CONFLICT' | 'OUTBOX_NOT_FOUND' | 'OUTBOX_INVALID', message?: string) {
    super(message ?? code);
    this.name = 'OutboxError';
  }
}

export function stableHash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function makeDedupeKey(taskId: string, attemptNo: number): string {
  return `${taskId}:${attemptNo}`;
}

export class OutboxLedger {
  private records = new Map<string, OutboxRecord>();
  private queue: DeliveryHint[] = [];
  private nextId = 1;

  constructor(private readonly now: () => string = () => new Date().toISOString()) {}

  addForAttempt(attempt: TaskAttempt, context: unknown = { taskId: attempt.taskId, attemptNo: attempt.attemptNo }): OutboxRecord {
    const dedupeKey = makeDedupeKey(attempt.taskId, attempt.attemptNo);
    const contextHash = stableHash(context);
    const existing = this.records.get(dedupeKey);
    if (existing) {
      if (existing.contextHash !== contextHash) {
        throw new OutboxError('OUTBOX_IDEMPOTENCY_CONFLICT', `outbox key ${dedupeKey} exists with different context`);
      }
      return this.copy(existing);
    }
    const rec: OutboxRecord = {
      outboxId: `outbox-${this.nextId++}`,
      taskId: attempt.taskId,
      attemptNo: attempt.attemptNo,
      attemptId: attempt.attemptId,
      dedupeKey,
      contextHash,
      state: 'PENDING',
      createdAt: this.now(),
      relayCount: 0,
    };
    this.records.set(dedupeKey, rec);
    return this.copy(rec);
  }

  private copy(r: OutboxRecord): OutboxRecord {
    return structuredClone(r);
  }

  get(dedupeKey: string): OutboxRecord | undefined {
    const r = this.records.get(dedupeKey);
    return r ? this.copy(r) : undefined;
  }

  list(): OutboxRecord[] {
    return [...this.records.values()].sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey)).map((r) => this.copy(r));
  }

  /** Relay all not-yet-claimed rows. Queue duplicates are handled by the consumer idempotently. */
  relay(): DeliveryHint[] {
    const emitted: DeliveryHint[] = [];
    for (const rec of [...this.records.values()].sort((a, b) => a.dedupeKey.localeCompare(b.dedupeKey))) {
      if (rec.state !== 'PENDING') continue;
      const hint: DeliveryHint = { taskId: rec.taskId, attemptNo: rec.attemptNo, dedupeKey: rec.dedupeKey };
      rec.relayCount += 1;
      this.queue.push(hint);
      emitted.push(hint);
    }
    return emitted;
  }

  queueSnapshot(): DeliveryHint[] {
    return structuredClone(this.queue);
  }

  clearQueue(): void {
    this.queue = [];
  }

  /** Atomic claim of an attempt's delivery; only the first caller can claim. */
  claim(hint: DeliveryHint, workerId = 'batch-c-test-worker'): boolean {
    const rec = this.records.get(hint.dedupeKey);
    if (!rec) throw new OutboxError('OUTBOX_NOT_FOUND', hint.dedupeKey);
    if (rec.state === 'CLAIMED') return false;
    rec.state = 'CLAIMED';
    rec.claimedAt = this.now();
    rec.claimedBy = workerId;
    this.queue = this.queue.filter((q) => q.dedupeKey !== hint.dedupeKey);
    return true;
  }

  snapshot(): OutboxSnapshot {
    return { records: this.list(), queue: structuredClone(this.queue), nextId: this.nextId };
  }

  static fromSnapshot(s: OutboxSnapshot, now: () => string = () => new Date().toISOString()): OutboxLedger {
    const o = new OutboxLedger(now);
    for (const r of s.records) o.records.set(r.dedupeKey, structuredClone(r));
    o.queue = structuredClone(s.queue);
    o.nextId = s.nextId;
    return o;
  }
}

export type CommitHooks = {
  beforeCommit?: () => void;
  afterFirstWrite?: (attempt: TaskAttempt) => void;
};
export type CommitPhases = 'precommit' | 'after-first-write' | 'success';

/**
 * Test-only atomic boundary: business beginAttempt + outbox row are a pair.
 * Faults before any write or after the first write restore BOTH stores exactly.
 * (Reference-store atomicity only; not a DB durability/transaction proof.)
 */
export class AttemptOutboxService {
  constructor(
    public store: InMemoryBusinessStore,
    public outbox: OutboxLedger,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  beginAttemptWithOutbox(taskId: string, hooks: CommitHooks = {}): TaskAttempt {
    const storeBefore = this.store.snapshot();
    const outboxBefore = this.outbox.snapshot();
    try {
      hooks.beforeCommit?.();
      const attempt = this.store.beginAttempt(taskId, { actor: { kind: 'human', id: 'batch-c-outbox-fixture' } });
      hooks.afterFirstWrite?.(attempt);
      this.outbox.addForAttempt(attempt);
      return attempt;
    } catch (e) {
      this.store = new InMemoryBusinessStore(storeBefore, this.now);
      this.outbox = OutboxLedger.fromSnapshot(outboxBefore, this.now);
      throw e;
    }
  }
}
