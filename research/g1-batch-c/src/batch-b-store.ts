/**
 * MAICUT P0.5-04 G1 — Batch B VAL-05/06 test-only in-memory business store.
 * Synthetic, in-memory only. Never imported by production code. No queue/network/credential.
 */
import { isDeepStrictEqual } from 'node:util';
import {
  AcceptedTaskResultSchema,
  ProductionTaskSchema,
  TaskAttemptSchema,
  isAttemptTerminal,
  isAttemptTransitionAllowed,
  isTaskTransitionAllowed,
  type AcceptedTaskResult,
  type ActorRef,
  type AttemptStatus,
  type CandidateRejection,
  type ProductionTask,
  type TaskAttempt,
  type TaskStatus,
  type TaskTransitionContext,
} from './batch-b-model';

export type StoreErrorCode =
  | 'NOT_FOUND'
  | 'DUPLICATE_TASK'
  | 'DUPLICATE_ATTEMPT_ID'
  | 'DUPLICATE_ATTEMPT_NO'
  | 'DUPLICATE_RETRY'
  | 'STALE_REVISION'
  | 'STALE_ATTEMPT_STATUS'
  | 'ILLEGAL_TRANSITION'
  | 'INVALID_STATE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'IMMUTABLE_FIELD'
  | 'SCHEMA_INVALID'
  | 'DUPLICATE_ACCEPTED'
  | 'ACCEPTANCE_REQUIRES_TRANSACTION'
  | 'HOOK_FAILED';

export class StoreError extends Error {
  constructor(public readonly code: StoreErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'StoreError';
  }
}

export function hasCode(err: unknown, code: string): boolean {
  return err instanceof StoreError && err.code === code;
}

export type StoreState = {
  tasks?: ProductionTask[];
  attempts?: TaskAttempt[];
  accepted?: AcceptedTaskResult[];
};

export type CreateTaskInput = {
  taskId: string;
  goal: string;
  inputRefs: ProductionTask['inputRefs'];
  createdBy: ActorRef;
  priority?: number;
  deadlineAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AttemptPatch = Partial<
  Pick<TaskAttempt, 'workerId' | 'lease' | 'startedAt' | 'finishedAt' | 'error' | 'rendererVersion' | 'cost' | 'outputRef'>
>;

export type TransitionAttemptInput = {
  attemptId: string;
  expectedStatus: AttemptStatus;
  to: AttemptStatus;
  patch?: AttemptPatch & Record<string, unknown>;
};

export type TransitionTaskInput = {
  taskId: string;
  expectedRevision: number;
  to: TaskStatus;
  reason?: string;
};

export type RejectInput = {
  taskId: string;
  attemptId: string;
  actor: ActorRef;
  reason?: string;
  expectedRevision: number;
};

export type RetryInput = {
  taskId: string;
  retryOfAttemptId: string;
  actor: ActorRef;
  expectedRevision: number;
};

export type ReconcileDecision =
  | { kind: 'DISPATCH_HINT'; taskId: string; attemptNo: number; attemptId: string }
  | { kind: 'AWAITING_ACCEPTANCE'; taskId: string; attemptId: string }
  | { kind: 'REJECTED_AWAITING_RETRY_DECISION'; taskId: string; attemptId: string }
  | { kind: 'ALREADY_ACCEPTED'; taskId: string; resultId: string }
  | { kind: 'MANUAL_RECONCILIATION'; taskId: string; attemptId: string }
  | { kind: 'RETRY_POLICY_REQUIRED'; taskId: string; attemptId: string }
  | { kind: 'NO_ACTION'; taskId: string; reason: string }
  | { kind: 'INCONSISTENT'; taskId: string; reason: string };

export type IgnoredHint = { kind: 'IGNORED'; taskId: string; attemptNo: number; reason: string };

export type DeliveryHint = { taskId: string; attemptNo: number };

const ALLOWED_ATTEMPT_PATCH_KEYS = new Set([
  'workerId',
  'lease',
  'startedAt',
  'finishedAt',
  'error',
  'rendererVersion',
  'cost',
  'outputRef',
]);

export type CommitOperation = 'retryRejectedCandidate' | 'appendAcceptedResult';
export type PreparedCommit = {
  operation: CommitOperation;
  task: ProductionTask;
  attempt?: TaskAttempt;
  accepted?: AcceptedTaskResult;
};

const clone = <T>(v: T): T => structuredClone(v);

export class InMemoryBusinessStore {
  private tasks = new Map<string, ProductionTask>();
  private attempts = new Map<string, TaskAttempt>();
  private accepted = new Map<string, AcceptedTaskResult>();
  private seq = 0;
  public hooks: {
    afterInitialChecks?: (operation: 'rejectCurrentCandidate' | 'retryRejectedCandidate') => void;
    /** Called only after ALL prepared records have been constructed and schema-validated; before any write. */
    beforeCommit?: (prepared: PreparedCommit) => void;
    /** Fault-injection point after the first write of the explicit two-object commit; a throw restores both maps. */
    afterFirstCommitWrite?: (prepared: PreparedCommit) => void;
  } = {};
  private nowFn: () => string;

  constructor(initial?: StoreState, nowFn: () => string = () => new Date().toISOString()) {
    this.nowFn = nowFn;
    for (const t of initial?.tasks ?? []) this.tasks.set(t.taskId, clone(t));
    for (const a of initial?.attempts ?? []) this.attempts.set(a.attemptId, clone(a));
    for (const r of initial?.accepted ?? []) this.accepted.set(r.resultId, clone(r));
  }

  private now(): string {
    return this.nowFn();
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}_${this.seq}_${Math.random().toString(36).slice(2, 8)}`;
  }

  snapshot(): Required<StoreState> {
    return {
      tasks: [...this.tasks.values()].sort((a, b) => a.taskId.localeCompare(b.taskId)).map(clone),
      attempts: [...this.attempts.values()].sort((a, b) => a.taskId.localeCompare(b.taskId) || a.attemptNo - b.attemptNo).map(clone),
      accepted: [...this.accepted.values()].sort((a, b) => a.resultId.localeCompare(b.resultId)).map(clone),
    };
  }

  getTask(taskId: string): ProductionTask | undefined {
    const t = this.tasks.get(taskId);
    return t ? clone(t) : undefined;
  }

  getAttempt(attemptId: string): TaskAttempt | undefined {
    const a = this.attempts.get(attemptId);
    return a ? clone(a) : undefined;
  }

  getAcceptedByTask(taskId: string): AcceptedTaskResult | undefined {
    const r = [...this.accepted.values()].find((x) => x.taskId === taskId);
    return r ? clone(r) : undefined;
  }

  listAttempts(taskId: string): TaskAttempt[] {
    return [...this.attempts.values()]
      .filter((a) => a.taskId === taskId)
      .sort((a, b) => a.attemptNo - b.attemptNo)
      .map(clone);
  }

  currentAttempt(taskId: string): TaskAttempt | undefined {
    return this.listAttempts(taskId).at(-1);
  }

  private requireTask(taskId: string): ProductionTask {
    const task = this.tasks.get(taskId);
    if (!task) throw new StoreError('NOT_FOUND', `task ${taskId} not found`);
    return task;
  }

  private bumpTask(task: ProductionTask, patch: Partial<ProductionTask> = {}): ProductionTask {
    const next = ProductionTaskSchema.parse({
      ...task,
      ...patch,
      revision: task.revision + 1,
      updatedAt: this.now(),
    });
    this.tasks.set(next.taskId, next);
    return next;
  }

  /**
   * Explicit two-object commit used by retry and acceptance.
   * Both resulting objects are fully built/schema-validated by the caller before this is called.
   * The two map writes contain no business validation. Snapshot/restore gives all-or-nothing behavior
   * for a commit-stage exception (including the test-only afterFirstCommitWrite fault hook).
   */
  private commitPreparedPair(operation: CommitOperation, prepared: PreparedCommit, firstWrite: () => void, secondWrite: () => void): void {
    const tasksBefore = new Map(this.tasks);
    const attemptsBefore = new Map(this.attempts);
    const acceptedBefore = new Map(this.accepted);
    try {
      firstWrite();
      this.hooks.afterFirstCommitWrite?.(prepared);
      secondWrite();
    } catch (e) {
      this.tasks = tasksBefore;
      this.attempts = attemptsBefore;
      this.accepted = acceptedBefore;
      throw e;
    }
  }

  private hasRejection(task: ProductionTask, attemptId: string): boolean {
    return task.candidateRejections.some((r) => r.attemptId === attemptId);
  }

  private taskTransitionContext(task: ProductionTask): TaskTransitionContext {
    const current = this.currentAttempt(task.taskId);
    return {
      currentAttemptStatus: current?.status ?? null,
      currentAttemptRejected: current ? this.hasRejection(task, current.attemptId) : false,
      acceptedResultExists: [...this.accepted.values()].some((r) => r.taskId === task.taskId),
    };
  }

  createTask(input: CreateTaskInput): ProductionTask {
    const now = this.now();
    const parsed = ProductionTaskSchema.parse({
      schemaVersion: 1,
      taskId: input.taskId,
      goal: input.goal,
      inputRefs: input.inputRefs,
      status: 'OPEN',
      createdBy: input.createdBy,
      priority: input.priority ?? 0,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? input.createdAt ?? now,
      revision: 1,
      candidateRejections: [],
      ...(input.deadlineAt !== undefined ? { deadlineAt: input.deadlineAt } : {}),
    });
    if (this.tasks.has(parsed.taskId)) throw new StoreError('DUPLICATE_TASK', parsed.taskId);
    this.tasks.set(parsed.taskId, parsed);
    return clone(parsed);
  }

  /** Explicit record insert used by the reference repo and by synthetic schema fixtures. */
  addAttemptRecord(input: TaskAttempt): TaskAttempt {
    let attempt: TaskAttempt;
    try {
      attempt = TaskAttemptSchema.parse(input);
    } catch (e) {
      throw new StoreError('SCHEMA_INVALID', String(e));
    }
    const task = this.requireTask(attempt.taskId);
    if (this.attempts.has(attempt.attemptId)) throw new StoreError('DUPLICATE_ATTEMPT_ID', attempt.attemptId);
    if ([...this.attempts.values()].some((a) => a.taskId === attempt.taskId && a.attemptNo === attempt.attemptNo)) {
      throw new StoreError('DUPLICATE_ATTEMPT_NO', `${attempt.taskId}:${attempt.attemptNo}`);
    }
    if (attempt.taskId !== task.taskId) throw new StoreError('INVALID_STATE', 'attempt taskId mismatch');
    if (task.status === 'ACCEPTED' || task.status === 'CANCELED') throw new StoreError('INVALID_STATE', 'task is terminal');
    if (attempt.retryOfAttemptId !== undefined) {
      const source = this.attempts.get(attempt.retryOfAttemptId);
      if (!source || source.taskId !== attempt.taskId) throw new StoreError('INVALID_STATE', 'retry source missing/different task');
      if (source.status !== 'SUCCEEDED') throw new StoreError('INVALID_STATE', 'retry source is not SUCCEEDED');
      if (!this.hasRejection(task, source.attemptId)) throw new StoreError('INVALID_STATE', 'retry source has no CandidateRejection');
      if ([...this.attempts.values()].some((a) => a.taskId === attempt.taskId && a.retryOfAttemptId === attempt.retryOfAttemptId)) {
        throw new StoreError('DUPLICATE_RETRY', attempt.retryOfAttemptId);
      }
    }
    const others = [...this.attempts.values()].filter((a) => a.taskId === attempt.taskId);
    if (others.length > 0 && attempt.attemptNo !== Math.max(...others.map((a) => a.attemptNo)) + 1) {
      throw new StoreError('INVALID_STATE', 'attemptNo is not the next monotonic number');
    }
    if (others.length === 0 && attempt.attemptNo !== 1) throw new StoreError('INVALID_STATE', 'first attemptNo must be 1');
    if (others.filter((a) => !isAttemptTerminal(a.status)).length > 0) {
      throw new StoreError('INVALID_STATE', 'an existing attempt is still non-terminal');
    }
    this.attempts.set(attempt.attemptId, clone(attempt));
    return clone(attempt);
  }

  beginAttempt(taskId: string, opts: { expectedTaskRevision?: number; actor?: ActorRef } = {}): TaskAttempt {
    const task = this.requireTask(taskId);
    if (opts.expectedTaskRevision !== undefined && task.revision !== opts.expectedTaskRevision) {
      throw new StoreError('STALE_REVISION', `${task.revision} != ${opts.expectedTaskRevision}`);
    }
    if (task.status !== 'OPEN') throw new StoreError('INVALID_STATE', 'attempt may begin only on an OPEN task');
    const latest = this.currentAttempt(taskId);
    if (latest) {
      if (latest.status === 'SUCCEEDED') throw new StoreError('INVALID_STATE', 'SUCCEEDED attempt needs explicit accept/reject path, not beginAttempt');
      if (!isAttemptTerminal(latest.status)) throw new StoreError('INVALID_STATE', 'current attempt is still live');
    }
    const actor = opts.actor ?? { kind: 'system' as const, id: 'g1-batch-b-test-runner' };
    const nextNo = (latest?.attemptNo ?? 0) + 1;
    const attempt = this.addAttemptRecord({
      schemaVersion: 1,
      attemptId: this.nextId('attempt'),
      taskId,
      attemptNo: nextNo,
      createdBy: actor,
      createdAt: this.now(),
      status: 'PENDING',
    });
    this.bumpTask(task, {});
    return attempt;
  }

  transitionTask(input: TransitionTaskInput): ProductionTask {
    const task = this.requireTask(input.taskId);
    if (task.revision !== input.expectedRevision) throw new StoreError('STALE_REVISION', `${task.revision} != ${input.expectedRevision}`);
    if (input.to === 'ACCEPTED') throw new StoreError('ACCEPTANCE_REQUIRES_TRANSACTION', 'use appendAcceptedResult (D-09 gate)');
    if (!isTaskTransitionAllowed(task.status, input.to, this.taskTransitionContext(task))) {
      throw new StoreError('ILLEGAL_TRANSITION', `${task.status} -> ${input.to}`);
    }
    const patch: Partial<ProductionTask> = { status: input.to };
    if (input.to === 'CANCELED') patch.canceledAt = this.now();
    return clone(this.bumpTask(task, patch));
  }

  /** Test-only mutation path for allowed Task fields; immutable field names are rejected. */
  patchTask(
    taskId: string,
    expectedRevision: number,
    patch: Partial<Pick<ProductionTask, 'priority' | 'deadlineAt'>> & Record<string, unknown>,
  ): ProductionTask {
    const task = this.requireTask(taskId);
    if (task.revision !== expectedRevision) throw new StoreError('STALE_REVISION', `${task.revision} != ${expectedRevision}`);
    for (const key of Object.keys(patch)) {
      if (key !== 'priority' && key !== 'deadlineAt') throw new StoreError('IMMUTABLE_FIELD', key);
    }
    const next = ProductionTaskSchema.parse({ ...task, ...patch, revision: task.revision + 1, updatedAt: this.now() });
    this.tasks.set(next.taskId, next);
    return clone(next);
  }

  transitionAttempt(input: TransitionAttemptInput): TaskAttempt {
    const cur = this.attempts.get(input.attemptId);
    if (!cur) throw new StoreError('NOT_FOUND', input.attemptId);
    if (cur.status !== input.expectedStatus) throw new StoreError('STALE_ATTEMPT_STATUS', `${cur.status} != ${input.expectedStatus}`);
    if (isAttemptTerminal(cur.status)) throw new StoreError('IMMUTABLE_FIELD', 'terminal attempt is immutable');
    if (!isAttemptTransitionAllowed(cur.status, input.to)) {
      throw new StoreError('ILLEGAL_TRANSITION', `${cur.status} -> ${input.to}`);
    }
    const next: Record<string, unknown> = clone(cur) as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(input.patch ?? {})) {
      if (!ALLOWED_ATTEMPT_PATCH_KEYS.has(key)) throw new StoreError('IMMUTABLE_FIELD', key);
      if (value !== undefined) next[key] = clone(value);
    }
    next.status = input.to;
    let parsed: TaskAttempt;
    try {
      parsed = TaskAttemptSchema.parse(next);
    } catch (e) {
      throw new StoreError('SCHEMA_INVALID', String(e));
    }
    this.attempts.set(parsed.attemptId, parsed);
    return clone(parsed);
  }

  private rejectionComparisonMatches(existing: CandidateRejection, input: RejectInput): boolean {
    return isDeepStrictEqual(existing.rejectedBy, input.actor) && existing.reason === input.reason;
  }

  private findRejection(task: ProductionTask, attemptId: string): CandidateRejection | undefined {
    return task.candidateRejections.find((r) => r.attemptId === attemptId);
  }

  /**
   * R3 ordering: idempotency lookup (reject key) BEFORE expectedRevision/state guards.
   * A keyed result with matching fingerprint returns; different fingerprint conflicts (no overwrite).
   */
  rejectCurrentCandidate(input: RejectInput): { rejection: CandidateRejection; created: boolean } {
    const task0 = this.tasks.get(input.taskId);
    const existing0 = task0 ? this.findRejection(task0, input.attemptId) : undefined;
    if (existing0) {
      if (this.rejectionComparisonMatches(existing0, input)) return { rejection: clone(existing0), created: false };
      throw new StoreError('IDEMPOTENCY_CONFLICT', 'reject key exists with different rejectedBy/reason');
    }
    const task = this.requireTask(input.taskId);
    if (task.revision !== input.expectedRevision) throw new StoreError('STALE_REVISION', `${task.revision} != ${input.expectedRevision}`);
    if (task.status !== 'AWAITING_ACCEPTANCE') throw new StoreError('INVALID_STATE', 'reject requires AWAITING_ACCEPTANCE');
    const current = this.currentAttempt(task.taskId);
    if (!current || current.attemptId !== input.attemptId) throw new StoreError('INVALID_STATE', 'reject attempt is not current');
    if (current.status !== 'SUCCEEDED') throw new StoreError('INVALID_STATE', 'reject attempt is not SUCCEEDED');
    if (this.getAcceptedByTask(task.taskId)) throw new StoreError('INVALID_STATE', 'task already has accepted result');

    this.hooks.afterInitialChecks?.('rejectCurrentCandidate');

    // Any concurrent/interleaved commit must now be observed by a key re-check, before revision checks.
    const taskAfterHook = this.requireTask(input.taskId);
    const afterHookRejection = this.findRejection(taskAfterHook, input.attemptId);
    if (afterHookRejection) {
      if (this.rejectionComparisonMatches(afterHookRejection, input)) return { rejection: clone(afterHookRejection), created: false };
      throw new StoreError('IDEMPOTENCY_CONFLICT', 'reject key exists with different rejectedBy/reason');
    }
    if (taskAfterHook.revision !== input.expectedRevision) throw new StoreError('STALE_REVISION', 'revision changed before write');
    if (taskAfterHook.status !== 'AWAITING_ACCEPTANCE') throw new StoreError('INVALID_STATE', 'state changed before write');
    if (this.accepted.has(task.taskId)) throw new StoreError('INVALID_STATE', 'accepted appeared before write');

    const rejection = {
      rejectionId: this.nextId('rejection'),
      attemptId: input.attemptId,
      rejectedAt: this.now(),
      rejectedBy: clone(input.actor),
      ...(input.reason !== undefined ? { reason: input.reason } : {}),
    };
    const next = ProductionTaskSchema.parse({
      ...taskAfterHook,
      status: 'OPEN',
      candidateRejections: [...taskAfterHook.candidateRejections, rejection],
      revision: taskAfterHook.revision + 1,
      updatedAt: this.now(),
    });
    this.tasks.set(taskAfterHook.taskId, next);
    return { rejection: clone(rejection), created: true };
  }

  /** R3 ordering: idempotency lookup (retry key) BEFORE expectedRevision/current-attempt guards. */
  retryRejectedCandidate(input: RetryInput): { attempt: TaskAttempt; created: boolean } {
    const existing0 = [...this.attempts.values()].find(
      (a) => a.taskId === input.taskId && a.retryOfAttemptId === input.retryOfAttemptId,
    );
    if (existing0) {
      if (isDeepStrictEqual(existing0.createdBy, input.actor)) return { attempt: clone(existing0), created: false };
      throw new StoreError('IDEMPOTENCY_CONFLICT', 'retry key exists with different createdBy');
    }
    const task = this.requireTask(input.taskId);
    if (task.revision !== input.expectedRevision) throw new StoreError('STALE_REVISION', `${task.revision} != ${input.expectedRevision}`);
    if (task.status !== 'OPEN') throw new StoreError('INVALID_STATE', 'retry requires OPEN task');
    if (this.getAcceptedByTask(task.taskId)) throw new StoreError('INVALID_STATE', 'task already has accepted result');
    const source = this.attempts.get(input.retryOfAttemptId);
    if (!source || source.taskId !== input.taskId) throw new StoreError('NOT_FOUND', input.retryOfAttemptId);
    if (source.status !== 'SUCCEEDED') throw new StoreError('INVALID_STATE', 'retry source is not SUCCEEDED');
    if (!this.hasRejection(task, source.attemptId)) throw new StoreError('INVALID_STATE', 'retry source has no CandidateRejection');
    const current = this.currentAttempt(task.taskId);
    if (!current || current.attemptId !== source.attemptId) throw new StoreError('INVALID_STATE', 'retry source is not current');

    this.hooks.afterInitialChecks?.('retryRejectedCandidate');

    const existingAfterHook = [...this.attempts.values()].find(
      (a) => a.taskId === input.taskId && a.retryOfAttemptId === input.retryOfAttemptId,
    );
    if (existingAfterHook) {
      if (isDeepStrictEqual(existingAfterHook.createdBy, input.actor)) return { attempt: clone(existingAfterHook), created: false };
      throw new StoreError('IDEMPOTENCY_CONFLICT', 'retry key exists with different createdBy');
    }
    const taskAfterHook = this.requireTask(input.taskId);
    if (taskAfterHook.revision !== input.expectedRevision) throw new StoreError('STALE_REVISION', 'revision changed before write');
    if (taskAfterHook.status !== 'OPEN') throw new StoreError('INVALID_STATE', 'state changed before write');
    if (this.hasRejection(taskAfterHook, source.attemptId) === false) throw new StoreError('INVALID_STATE', 'rejection disappeared');
    const currentAfterHook = this.currentAttempt(taskAfterHook.taskId);
    if (!currentAfterHook || currentAfterHook.attemptId !== source.attemptId) throw new StoreError('INVALID_STATE', 'current attempt changed before write');

    // BUILD + VALIDATE BOTH RESULT OBJECTS BEFORE ANY WRITE. No validation/parse occurs after commit starts.
    const parsed = TaskAttemptSchema.parse({
      schemaVersion: 1 as const,
      attemptId: this.nextId('attempt'),
      taskId: input.taskId,
      attemptNo: currentAfterHook.attemptNo + 1,
      createdBy: clone(input.actor),
      retryOfAttemptId: source.attemptId,
      createdAt: this.now(),
      status: 'PENDING' as const,
    });
    const updatedTask = ProductionTaskSchema.parse({
      ...taskAfterHook,
      revision: taskAfterHook.revision + 1,
      updatedAt: this.now(),
    });
    const prepared: PreparedCommit = { operation: 'retryRejectedCandidate', task: updatedTask, attempt: parsed };
    this.hooks.beforeCommit?.(prepared);
    this.commitPreparedPair(
      'retryRejectedCandidate', prepared,
      () => this.attempts.set(parsed.attemptId, parsed),
      () => this.tasks.set(updatedTask.taskId, updatedTask),
    );
    return { attempt: clone(parsed), created: true };
  }

  /**
   * Candidate D-09-gate append: only same-task current SUCCEEDED attempt, qc PASS (schema), hash match (schema).
   * AcceptedTaskResult and updated Task are both built/schema-validated BEFORE the commit hook/write.
   * The explicit commit helper applies accepted record + Task ACCEPTED as an all-or-nothing pair.
   */
  appendAcceptedResult(input: AcceptedTaskResult): { result: AcceptedTaskResult; created: boolean } {
    let result: AcceptedTaskResult;
    try {
      result = AcceptedTaskResultSchema.parse(input);
    } catch (e) {
      throw new StoreError('SCHEMA_INVALID', String(e));
    }
    const alreadyById = this.accepted.get(result.resultId);
    if (alreadyById) {
      if (isDeepStrictEqual(alreadyById, result)) return { result: clone(alreadyById), created: false };
      throw new StoreError('IDEMPOTENCY_CONFLICT', 'resultId exists with different content');
    }
    const task = this.requireTask(result.taskId);
    if ([...this.accepted.values()].some((r) => r.taskId === result.taskId || r.attemptId === result.attemptId)) {
      throw new StoreError('DUPLICATE_ACCEPTED', 'task/attempt already has an accepted result');
    }
    const attempt = this.attempts.get(result.attemptId);
    if (!attempt) throw new StoreError('NOT_FOUND', result.attemptId);
    if (attempt.taskId !== result.taskId) throw new StoreError('INVALID_STATE', 'accepted attempt belongs to different task');
    if (attempt.status !== 'SUCCEEDED') throw new StoreError('INVALID_STATE', 'accepted attempt is not SUCCEEDED');
    if (task.status !== 'AWAITING_ACCEPTANCE') throw new StoreError('INVALID_STATE', 'task is not AWAITING_ACCEPTANCE');
    const current = this.currentAttempt(task.taskId);
    if (!current || current.attemptId !== attempt.attemptId) throw new StoreError('INVALID_STATE', 'accepted attempt is not current');
    if (this.hasRejection(task, attempt.attemptId)) throw new StoreError('INVALID_STATE', 'cannot accept a rejected candidate');

    // BUILD + VALIDATE THE UPDATED TASK BEFORE ANY WRITE. Accepted input was schema-validated above.
    const updatedTask = ProductionTaskSchema.parse({
      ...task,
      status: 'ACCEPTED',
      acceptedResultId: result.resultId,
      revision: task.revision + 1,
      updatedAt: this.now(),
    });
    const prepared: PreparedCommit = { operation: 'appendAcceptedResult', task: updatedTask, accepted: result };
    this.hooks.beforeCommit?.(prepared);
    this.commitPreparedPair(
      'appendAcceptedResult', prepared,
      () => this.accepted.set(result.resultId, clone(result)),
      () => this.tasks.set(updatedTask.taskId, updatedTask),
    );
    return { result: clone(result), created: true };
  }

  reconcile(taskId: string): ReconcileDecision {
    const task = this.tasks.get(taskId);
    if (!task) return { kind: 'INCONSISTENT', taskId, reason: 'TASK_NOT_FOUND' };
    const accepted = this.getAcceptedByTask(taskId);
    const attempts = this.listAttempts(taskId);
    if (accepted && task.status !== 'ACCEPTED') return { kind: 'INCONSISTENT', taskId, reason: 'ACCEPTED_WITHOUT_ACCEPTED_TASK_STATE' };
    if (task.status === 'ACCEPTED') {
      return accepted ? { kind: 'ALREADY_ACCEPTED', taskId, resultId: accepted.resultId } : { kind: 'INCONSISTENT', taskId, reason: 'ACCEPTED_TASK_WITHOUT_RESULT' };
    }
    if (accepted) return { kind: 'INCONSISTENT', taskId, reason: 'UNEXPECTED_ACCEPTED_RESULT' };
    const numberingOk = attempts.every((a, i) => a.attemptNo === i + 1);
    if (!numberingOk) return { kind: 'INCONSISTENT', taskId, reason: 'INVALID_ATTEMPT_NUMBERING' };
    if (attempts.filter((a) => !isAttemptTerminal(a.status)).length > 1) {
      return { kind: 'INCONSISTENT', taskId, reason: 'MULTIPLE_NON_TERMINAL_ATTEMPTS' };
    }
    const current = attempts.at(-1);
    if (task.status === 'CANCELED') return { kind: 'NO_ACTION', taskId, reason: 'CANCELED_TASK' };
    if (task.status === 'AWAITING_ACCEPTANCE') {
      if (!current || current.status !== 'SUCCEEDED' || this.hasRejection(task, current.attemptId)) {
        return { kind: 'INCONSISTENT', taskId, reason: 'AWAITING_ACCEPTANCE_GUARD_FAILED' };
      }
      return { kind: 'AWAITING_ACCEPTANCE', taskId, attemptId: current.attemptId };
    }
    // task.status === 'OPEN'
    if (!current) return { kind: 'NO_ACTION', taskId, reason: 'NO_ATTEMPT_EXPLICIT_CREATE_REQUIRED' };
    switch (current.status) {
      case 'PENDING':
        return { kind: 'DISPATCH_HINT', taskId, attemptNo: current.attemptNo, attemptId: current.attemptId };
      case 'RUNNING':
        return { kind: 'NO_ACTION', taskId, reason: 'ATTEMPT_RUNNING_NO_DUPLICATE_HINT' };
      case 'SUCCEEDED':
        return this.hasRejection(task, current.attemptId)
          ? { kind: 'REJECTED_AWAITING_RETRY_DECISION', taskId, attemptId: current.attemptId }
          : { kind: 'AWAITING_ACCEPTANCE', taskId, attemptId: current.attemptId };
      case 'FAILED':
      case 'CANCELED':
        return { kind: 'RETRY_POLICY_REQUIRED', taskId, attemptId: current.attemptId };
      case 'UNKNOWN':
        return { kind: 'MANUAL_RECONCILIATION', taskId, attemptId: current.attemptId };
    }
  }

  /** Treat a queue delivery as an opaque hint only; never create business records. */
  deliverHint(hint: DeliveryHint): ReconcileDecision | IgnoredHint {
    const task = this.tasks.get(hint.taskId);
    if (!task) return { kind: 'IGNORED', taskId: hint.taskId, attemptNo: hint.attemptNo, reason: 'ORPHAN_TASK' };
    const attempt = this.listAttempts(hint.taskId).find((a) => a.attemptNo === hint.attemptNo);
    if (!attempt) return { kind: 'IGNORED', taskId: hint.taskId, attemptNo: hint.attemptNo, reason: 'ORPHAN_ATTEMPT' };
    return this.reconcile(hint.taskId);
  }
}
