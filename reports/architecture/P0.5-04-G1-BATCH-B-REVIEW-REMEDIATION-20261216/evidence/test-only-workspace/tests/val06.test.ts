import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  AcceptedTaskResultSchema,
  HDR_FIELD_MAP,
  ProductionTaskSchema,
  TASK_STATUSES,
  TASK_ADJACENCY,
  TaskAttemptSchema,
  TaskStatusSchema,
  AttemptStatusSchema,
  isAttemptTerminal,
  isAttemptTransitionAllowed,
  isTaskTransitionAllowed,
} from '../src/model';
import { InMemoryBusinessStore, type PreparedCommit, type ReconcileDecision } from '../src/store';
import {
  validTask,
  validAttempt,
  validAccepted,
  artifact,
  freshStore,
  openWithPending,
  makeAwaiting,
  markFailed,
  markUnknown,
  acceptCurrent,
  expectStoreError,
  taskInput,
  INPUT_REF,
  HUMAN,
  HASH_A,
  HASH_B,
  T0,
  T1,
  FAILURE,
} from './helpers';

const clone = <T>(x: T): T => structuredClone(x);
function deleteField<T extends object>(o: T, k: string): Record<string, unknown> {
  const c = clone(o) as Record<string, unknown>;
  delete c[k];
  return c;
}

describe('VAL-06 — D-06: three-object schema and state-machine tests', () => {
  it('V06-01 — valid minimal ProductionTask/TaskAttempt/AcceptedTaskResult', () => {
    const t = validTask('v0601', { deadlineAt: T1, priority: 3 });
    const a = validAttempt('v0601', 1, {
      attemptId: 'v0601-a1', status: 'SUCCEEDED', outputRef: artifact('a'), rendererVersion: 'r1',
      cost: { amountUsd: 0, source: 'manual' }, workerId: 'worker-1', startedAt: T0, finishedAt: T1,
    });
    const r = validAccepted(t, a, { qc: { status: 'PASS', checkedAt: T1, findings: [] } });
    expect(t.deadlineAt).toBe(T1);
    expect(t.priority).toBe(3);
    expect(a.rendererVersion).toBe('r1');
    expect(a.cost).toEqual({ amountUsd: 0, source: 'manual' });
    expect(r.qc.status).toBe('PASS');
    expect(r.hash).toBe(HASH_A);
  });

  it('V06-02 — each required field removal is rejected with field-specific error', () => {
    const tasks = ['schemaVersion', 'taskId', 'goal', 'inputRefs', 'status', 'createdBy', 'createdAt', 'updatedAt', 'revision'];
    const attempts = ['schemaVersion', 'attemptId', 'taskId', 'attemptNo', 'createdBy', 'createdAt', 'status'];
    const accepts = ['schemaVersion', 'resultId', 'taskId', 'attemptId', 'outputRef', 'hash', 'acceptedAt', 'acceptedBy', 'qc'];
    const baseTask = validTask();
    const baseAttempt = validAttempt('task_1', 1);
    const baseAccepted = validAccepted(baseTask, validAttempt('task_1', 1, { status: 'SUCCEEDED', outputRef: artifact('a') }));
    for (const f of tasks) {
      const p = ProductionTaskSchema.safeParse(deleteField(baseTask, f));
      expect(p.success, `task missing ${f}`).toBe(false);
      if (!p.success) expect(p.error.issues.some((i) => i.path[0] === f), `task path ${f}`).toBe(true);
    }
    for (const f of attempts) {
      const p = TaskAttemptSchema.safeParse(deleteField(baseAttempt, f));
      expect(p.success, `attempt missing ${f}`).toBe(false);
      if (!p.success) expect(p.error.issues.some((i) => i.path[0] === f), `attempt path ${f}`).toBe(true);
    }
    for (const f of accepts) {
      const p = AcceptedTaskResultSchema.safeParse(deleteField(baseAccepted, f));
      expect(p.success, `accepted missing ${f}`).toBe(false);
      if (!p.success) expect(p.error.issues.some((i) => i.path[0] === f), `accepted path ${f}`).toBe(true);
    }
  });

  it('V06-03 — wrong types/enums, negative priority, invalid timestamp/SHA/size, version mismatch rejected', () => {
    const t = validTask();
    const a = validAttempt('task_1', 1);
    const bad = [
      ProductionTaskSchema.safeParse({ ...t, status: 'EXPIRED' }).success,
      ProductionTaskSchema.safeParse({ ...t, priority: -1 }).success,
      ProductionTaskSchema.safeParse({ ...t, createdAt: 'not-a-timestamp' }).success,
      ProductionTaskSchema.safeParse({ ...t, schemaVersion: 2 }).success,
      TaskAttemptSchema.safeParse({ ...a, attemptNo: 0 }).success,
      TaskAttemptSchema.safeParse({ ...a, status: 'ACCEPTED' }).success,
      TaskAttemptSchema.safeParse({ ...a, attemptId: 42 }).success,
      AcceptedTaskResultSchema.safeParse({ ...validAccepted(t, a), hash: 'bad' }).success,
      ProductionTaskSchema.safeParse({ ...t, inputRefs: [{ ...INPUT_REF, sha256: 'bad' }] }).success,
    ];
    expect(bad.every((x) => x === false)).toBe(true);
    const badArtifact = AcceptedTaskResultSchema.safeParse({
      ...validAccepted(t, a),
      outputRef: { ...artifact('a'), bytes: -1 },
    });
    expect(badArtifact.success).toBe(false);
  });

  it('V06-04 — global taskId unique; same-task attemptNo unique; cross-task same attemptNo allowed', () => {
    const s = freshStore();
    s.createTask(taskInput('v0604a'));
    expectStoreError(() => s.createTask(taskInput('v0604a')), 'DUPLICATE_TASK');
    s.beginAttempt('v0604a', { actor: HUMAN });
    expectStoreError(
      () => s.addAttemptRecord(validAttempt('v0604a', 1, { attemptId: 'v0604a-dupe' })),
      'DUPLICATE_ATTEMPT_NO',
    );
    s.createTask(taskInput('v0604b'));
    const a2 = s.beginAttempt('v0604b', { actor: HUMAN });
    expect(a2.attemptNo).toBe(1);
    expect(s.listAttempts('v0604a')).toHaveLength(1);
  });

  it('V06-05 — missing task/attempt references cannot be stored', () => {
    const s = freshStore();
    expectStoreError(() => s.addAttemptRecord(validAttempt('ghost_task', 1)), 'NOT_FOUND');
    expectStoreError(
      () => s.appendAcceptedResult(validAccepted(validTask('ghost_task'), validAttempt('ghost_task', 1, { status: 'SUCCEEDED', outputRef: artifact('a') }))),
      'NOT_FOUND',
    );
    const { task, attempt } = makeAwaiting(s, 'ref_task');
    const ghostAttempt = validAttempt('ref_task', 9, { attemptId: 'ghost_attempt', status: 'SUCCEEDED', outputRef: artifact('a') });
    expectStoreError(() => s.appendAcceptedResult(validAccepted(task, ghostAttempt)), 'NOT_FOUND');
    expect(s.getAcceptedByTask('ref_task')).toBeUndefined();
    expect(attempt.attemptId).toBeTruthy();
  });

  it('V06-06 — AcceptedTaskResult missing evidence or qc != PASS rejected', () => {
    const t = validTask();
    const a = validAttempt('task_1', 1, { status: 'SUCCEEDED', outputRef: artifact('a') });
    const good = validAccepted(t, a);
    for (const f of ['taskId', 'attemptId', 'outputRef', 'hash', 'acceptedBy', 'qc']) {
      expect(AcceptedTaskResultSchema.safeParse(deleteField(good, f)).success, f).toBe(false);
    }
    expect(AcceptedTaskResultSchema.safeParse({ ...good, qc: { status: 'FAIL' } }).success).toBe(false);
    expect(AcceptedTaskResultSchema.safeParse({ ...good, qc: undefined }).success).toBe(false);
  });

  it('V06-07 — accepted references different-task / FAILED / PENDING / missing attempt rejected', () => {
    const s = freshStore();
    const { task, attempt } = makeAwaiting(s, 'v0607a');
    s.createTask(taskInput('v0607b'));
    const otherAttempt = s.beginAttempt('v0607b', { actor: HUMAN });
    const otherTask = s.getTask('v0607b')!;
    expectStoreError(() => s.appendAcceptedResult(validAccepted(task, otherAttempt)), 'INVALID_STATE');

    const failStore = freshStore();
    openWithPending(failStore, 'v0607f');
    const failed = markFailed(failStore, failStore.currentAttempt('v0607f')!.attemptId);
    const failTask = failStore.getTask('v0607f')!;
    expectStoreError(() => failStore.appendAcceptedResult(validAccepted(failTask, failed)), 'INVALID_STATE');

    const pendingStore = freshStore();
    const pending = openWithPending(pendingStore, 'v0607p');
    expectStoreError(() => pendingStore.appendAcceptedResult(validAccepted(pendingStore.getTask('v0607p')!, pending.attempt)), 'INVALID_STATE');

    const missing = validAttempt('v0607a', 99, { attemptId: 'v0607_missing', status: 'SUCCEEDED', outputRef: artifact('a') });
    expectStoreError(() => s.appendAcceptedResult(validAccepted(task, missing)), 'NOT_FOUND');
    expect(s.getAcceptedByTask('v0607a')).toBeUndefined();
    expect(attempt.attemptId).toBeTruthy();
    expect(otherTask.taskId).toBe('v0607b');
  });

  it('V06-08 — accepted hash must equal outputRef.sha256 and be valid sha256', () => {
    const t = validTask();
    const a = validAttempt('task_1', 1, { status: 'SUCCEEDED', outputRef: artifact('a') });
    const good = validAccepted(t, a);
    const mismatch = { ...good, hash: HASH_B };
    expect(AcceptedTaskResultSchema.safeParse(mismatch).success).toBe(false);
    for (const h of ['', 'xyz', 'a'.repeat(63), 'A'.repeat(64)]) {
      expect(AcceptedTaskResultSchema.safeParse({ ...good, hash: h }).success).toBe(false);
    }
    expect(good.hash).toBe(good.outputRef.sha256);
  });

  it('V06-09 — duplicate accepted for task/attempt stays ≤1; append retry is idempotent', () => {
    const s = freshStore();
    const { task, attempt } = makeAwaiting(s, 'v0609');
    const r = validAccepted(task, attempt);
    const first = s.appendAcceptedResult(r);
    expect(first.created).toBe(true);
    const second = s.appendAcceptedResult(r);
    expect(second.created).toBe(false);
    expect(second.result).toEqual(first.result);
    expectStoreError(() => s.appendAcceptedResult(validAccepted(task, attempt, { resultId: 'v0609_result_2' })), 'DUPLICATE_ACCEPTED');
    expect(s.getTask('v0609')!.acceptedResultId).toBe(first.result.resultId);
    const snap = s.snapshot();
    expect(snap.accepted.filter((x) => x.taskId === 'v0609')).toHaveLength(1);
    expect(snap.accepted.filter((x) => x.attemptId === attempt.attemptId)).toHaveLength(1);
  });

  it('V06-10 — illegal Task transitions rejected; only four-state legal table; EXPIRED not a status', () => {
    expect(isTaskTransitionAllowed('ACCEPTED', 'OPEN')).toBe(false);
    expect(isTaskTransitionAllowed('CANCELED', 'OPEN')).toBe(false);
    expect(isTaskTransitionAllowed('OPEN', 'ACCEPTED')).toBe(false);
    expect(TaskStatusSchema.safeParse('EXPIRED').success).toBe(false);
    expect(TASK_STATUSES).toEqual(['OPEN', 'AWAITING_ACCEPTANCE', 'ACCEPTED', 'CANCELED']);
    const adjacency = new Set<string>();
    for (const from of TASK_STATUSES) for (const to of TASK_ADJACENCY[from]) adjacency.add(`${from}->${to}`);
    expect(adjacency).toEqual(new Set([
      'OPEN->AWAITING_ACCEPTANCE', 'OPEN->CANCELED', 'AWAITING_ACCEPTANCE->OPEN',
      'AWAITING_ACCEPTANCE->ACCEPTED', 'AWAITING_ACCEPTANCE->CANCELED',
    ]));
    expect(isTaskTransitionAllowed('OPEN', 'AWAITING_ACCEPTANCE', { currentAttemptStatus: 'SUCCEEDED' })).toBe(true);
    expect(isTaskTransitionAllowed('OPEN', 'AWAITING_ACCEPTANCE', { currentAttemptStatus: 'SUCCEEDED', currentAttemptRejected: true })).toBe(false);
    expect(isTaskTransitionAllowed('AWAITING_ACCEPTANCE', 'OPEN', { currentAttemptRejected: true })).toBe(true);
    expect(isTaskTransitionAllowed('AWAITING_ACCEPTANCE', 'OPEN')).toBe(false);
    expect(isTaskTransitionAllowed('AWAITING_ACCEPTANCE', 'ACCEPTED', { acceptedResultExists: true })).toBe(true);
    expect(isTaskTransitionAllowed('AWAITING_ACCEPTANCE', 'ACCEPTED')).toBe(false);
    for (const from of TASK_STATUSES) {
      for (const to of TASK_STATUSES) {
        if (!TASK_ADJACENCY[from].includes(to)) expect(isTaskTransitionAllowed(from, to, { currentAttemptStatus: 'SUCCEEDED' })).toBe(false);
      }
    }
  });

  it('V06-11 — illegal Attempt transitions / terminal immutability / arbitrary patch rejected', () => {
    expect(isAttemptTransitionAllowed('SUCCEEDED', 'RUNNING')).toBe(false);
    expect(isAttemptTransitionAllowed('PENDING', 'SUCCEEDED')).toBe(false);
    expect(AttemptStatusSchema.safeParse('ACCEPTED').success).toBe(false);
    for (const term of ['SUCCEEDED', 'FAILED', 'CANCELED'] as const) {
      expect(isAttemptTerminal(term)).toBe(true);
      for (const to of ['PENDING', 'RUNNING', 'FAILED', 'CANCELED', 'UNKNOWN'] as const) {
        if (to !== term) expect(isAttemptTransitionAllowed(term, to)).toBe(false);
      }
    }
    const s = freshStore();
    const { attempt } = openWithPending(s, 'v0611');
    const before = s.getAttempt(attempt.attemptId)!;
    expectStoreError(
      () => s.transitionAttempt({ attemptId: attempt.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { attemptId: 'hacked' } as never }),
      'IMMUTABLE_FIELD',
    );
    expect(s.getAttempt(attempt.attemptId)).toEqual(before);
    const s2 = freshStore();
    const awaiting = makeAwaiting(s2, 'v0611_term');
    expectStoreError(
      () => s2.transitionAttempt({ attemptId: awaiting.attempt.attemptId, expectedStatus: 'SUCCEEDED', to: 'RUNNING' }),
      'IMMUTABLE_FIELD',
    );
  });

  it('V06-12 — retry after FAILED creates monotonic new attempt and old attempt stays intact', () => {
    const s = freshStore();
    openWithPending(s, 'v0612');
    const failed = markFailed(s, s.currentAttempt('v0612')!.attemptId);
    const before = clone(failed);
    const retry = s.beginAttempt('v0612', { actor: HUMAN, expectedTaskRevision: s.getTask('v0612')!.revision });
    expect(retry.attemptNo).toBe(2);
    expect(retry.status).toBe('PENDING');
    expect(s.getAttempt(failed.attemptId)).toEqual(before);
    expect(s.listAttempts('v0612').map((a) => a.attemptNo)).toEqual([1, 2]);
    expect(retry.attemptId).not.toBe(failed.attemptId);
  });

  it('V06-13 — cancellation guards; deadline is attribute not EXPIRED; no auto state change', () => {
    const s = freshStore();
    s.createTask(taskInput('v0613c'));
    const t = s.getTask('v0613c')!;
    s.transitionTask({ taskId: 'v0613c', expectedRevision: t.revision, to: 'CANCELED' });
    const canceled = s.getTask('v0613c')!;
    expect(canceled.status).toBe('CANCELED');
    expect(canceled.canceledAt).toBeTruthy();
    expectStoreError(() => s.transitionTask({ taskId: 'v0613c', expectedRevision: canceled.revision, to: 'OPEN' }), 'ILLEGAL_TRANSITION');

    const acceptedStore = freshStore();
    const { task } = makeAwaiting(acceptedStore, 'v0613a');
    acceptCurrent(acceptedStore, 'v0613a');
    expectStoreError(
      () => acceptedStore.transitionTask({ taskId: 'v0613a', expectedRevision: acceptedStore.getTask('v0613a')!.revision, to: 'CANCELED' }),
      'ILLEGAL_TRANSITION',
    );
    expect(acceptedStore.getTask('v0613a')!.status).toBe('ACCEPTED');

    const deadlineStore = freshStore();
    deadlineStore.createTask(taskInput('v0613d', { deadlineAt: '2000-01-01T00:00:00.000Z' }));
    deadlineStore.beginAttempt('v0613d', { actor: HUMAN });
    const before = deadlineStore.getTask('v0613d')!;
    const d = deadlineStore.reconcile('v0613d');
    expect(d.kind).toBe('DISPATCH_HINT'); // no automatic expiry policy in Batch B
    expect(deadlineStore.getTask('v0613d')!.status).toBe('OPEN');
    expect(deadlineStore.getTask('v0613d')!.deadlineAt).toBe('2000-01-01T00:00:00.000Z');
    expect('expiredAt' in before).toBe(false);
    expect(TaskStatusSchema.safeParse('EXPIRED').success).toBe(false);
    expect(task.taskId).toBe('v0613a');
  });

  it('V06-14 — UNKNOWN cannot be accepted / no auto-resolution; explicit resolution paths only', () => {
    const s = freshStore();
    openWithPending(s, 'v0614');
    const unknown = markUnknown(s, s.currentAttempt('v0614')!.attemptId);
    const snap = s.snapshot();
    expect(s.reconcile('v0614').kind).toBe('MANUAL_RECONCILIATION');
    expect(s.snapshot()).toEqual(snap);
    expect(isAttemptTransitionAllowed('UNKNOWN', 'SUCCEEDED')).toBe(true);
    expect(isAttemptTransitionAllowed('UNKNOWN', 'FAILED')).toBe(true);
    expect(isAttemptTransitionAllowed('UNKNOWN', 'CANCELED')).toBe(true);
    expectStoreError(() => s.beginAttempt('v0614'), 'INVALID_STATE');
    const t = s.getTask('v0614')!;
    expectStoreError(() => s.appendAcceptedResult(validAccepted(t, unknown)), 'INVALID_STATE');
    expect(s.getTask('v0614')!.status).toBe('OPEN');
    expect(s.getAcceptedByTask('v0614')).toBeUndefined();
  });

  it('V06-15 — immutable task/attempt/accepted fields rejected; allowed priority patch bumps revision', () => {
    const s = freshStore();
    s.createTask(taskInput('v0615'));
    const t = s.getTask('v0615')!;
    const snap0 = s.snapshot();
    for (const field of ['taskId', 'goal', 'inputRefs', 'createdBy', 'createdAt']) {
      expectStoreError(() => s.patchTask('v0615', t.revision, { [field]: 'changed' } as never), 'IMMUTABLE_FIELD');
    }
    expect(s.snapshot()).toEqual(snap0);
    const allowed = s.patchTask('v0615', t.revision, { priority: 9 });
    expect(allowed.priority).toBe(9);
    expect(allowed.revision).toBe(t.revision + 1);
    expectStoreError(() => s.patchTask('v0615', allowed.revision, { updatedAt: T0 } as never), 'IMMUTABLE_FIELD');
    expect(() => s.patchTask('v0615', allowed.revision, { deadlineAt: 'not-a-time' })).toThrow();
    s.beginAttempt('v0615', { actor: HUMAN });
    const a = s.currentAttempt('v0615')!;
    expectStoreError(
      () => s.transitionAttempt({ attemptId: a.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { createdBy: HUMAN } as never }),
      'IMMUTABLE_FIELD',
    );
    expect(s.getAttempt(a.attemptId)).toEqual(a);

    const s2 = freshStore();
    const aw = makeAwaiting(s2, 'v0615a');
    const acc = acceptCurrent(s2, 'v0615a').result;
    const original = s2.getAcceptedByTask('v0615a')!;
    expectStoreError(() => s2.appendAcceptedResult({ ...acc, acceptedAt: T0 }), 'IDEMPOTENCY_CONFLICT');
    expect(s2.getAcceptedByTask('v0615a')).toEqual(original);
    expect(aw.attempt.attemptId).toBeTruthy();
  });

  it('V06-16 — attempt requires taskId; multi attempts list; accepted attribution and HDR field coverage', () => {
    const s = freshStore();
    s.createTask(taskInput('v0616'));
    const a1 = s.beginAttempt('v0616', { actor: HUMAN });
    const f1 = markFailed(s, a1.attemptId);
    const a2 = s.beginAttempt('v0616', { actor: HUMAN });
    expect(s.listAttempts('v0616').map((a) => a.attemptId)).toEqual([a1.attemptId, a2.attemptId]);
    expect(s.listAttempts('v0616').every((a) => a.taskId === 'v0616')).toBe(true);
    s.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    s.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: artifact('a') } });
    const t = s.getTask('v0616')!;
    s.transitionTask({ taskId: 'v0616', expectedRevision: t.revision, to: 'AWAITING_ACCEPTANCE' });
    const accepted = acceptCurrent(s, 'v0616').result;
    expect(accepted.taskId).toBe('v0616');
    expect(accepted.attemptId).toBe(a2.attemptId);
    expect(s.getAttempt(f1.attemptId)!.error).toEqual(FAILURE);
    expect(accepted.qc.status).toBe('PASS');
    expect(HDR_FIELD_MAP.productionTask).toEqual({ id: 'taskId', objective: 'goal', inputRefs: 'inputRefs', status: 'status', creator: 'createdBy', priority: 'priority' });
    expect(HDR_FIELD_MAP.taskAttempt).toMatchObject({ taskId: 'taskId', attemptNo: 'attemptNo', worker: 'workerId', lease: 'lease', error: 'error', rendererVersion: 'rendererVersion', cost: 'cost', outputRef: 'outputRef' });
    expect(HDR_FIELD_MAP.acceptedTaskResult).toMatchObject({ taskId: 'taskId', attemptId: 'attemptId', outputRef: 'outputRef', hash: 'hash', acceptedAt: 'acceptedAt', acceptedBy: 'acceptedBy', qc: 'qc' });
  });

  it('V06-17 — AWAITING→ACCEPTED only with accepted record; atomic pair; no revocation by immutability', () => {
    const s = freshStore();
    const { task, attempt } = makeAwaiting(s, 'v0617');
    const before = s.snapshot();
    expectStoreError(
      () => s.transitionTask({ taskId: 'v0617', expectedRevision: task.revision, to: 'ACCEPTED' }),
      'ACCEPTANCE_REQUIRES_TRANSACTION',
    );
    expect(s.snapshot()).toEqual(before);
    expect(s.getTask('v0617')!.status).toBe('AWAITING_ACCEPTANCE');
    const acceptInput = validAccepted(task, attempt);

    // Fault after both AcceptedTaskResult and updated Task are constructed/schema-validated, before any write.
    let prepared: PreparedCommit | undefined;
    let inside: ReturnType<InMemoryBusinessStore['snapshot']> | undefined;
    s.hooks.beforeCommit = (p) => { prepared = p; inside = s.snapshot(); throw new Error('INJECTED_ACCEPT_PREPARE'); };
    expect(() => s.appendAcceptedResult(acceptInput)).toThrow('INJECTED_ACCEPT_PREPARE');
    s.hooks.beforeCommit = undefined;
    expect(prepared!.operation).toBe('appendAcceptedResult');
    expect(prepared!.accepted).toEqual(acceptInput);
    expect(prepared!.task.status).toBe('ACCEPTED');
    expect(prepared!.task.acceptedResultId).toBe(acceptInput.resultId);
    expect(prepared!.task.revision).toBe(task.revision + 1);
    expect(AcceptedTaskResultSchema.safeParse(prepared!.accepted).success).toBe(true);
    expect(ProductionTaskSchema.safeParse(prepared!.task).success).toBe(true);
    expect(inside).toEqual(before);
    expect(s.snapshot()).toEqual(before);
    expect(s.getAcceptedByTask('v0617')).toBeUndefined();
    expect(s.getTask('v0617')!.status).toBe('AWAITING_ACCEPTANCE');
    expect(s.getTask('v0617')!.revision).toBe(task.revision);

    // Fault after first of the two commit writes: both maps must roll back.
    let duringPrepared: PreparedCommit | undefined;
    let firstWriteAcceptedId: string | undefined;
    let firstWriteTaskStatus: string | undefined;
    let firstWriteRevision = -1;
    s.hooks.afterFirstCommitWrite = (p) => {
      duringPrepared = p;
      firstWriteAcceptedId = s.getAcceptedByTask('v0617')?.resultId; // first write is visible here
      firstWriteTaskStatus = s.getTask('v0617')!.status;
      firstWriteRevision = s.getTask('v0617')!.revision;
      throw new Error('INJECTED_ACCEPT_COMMIT');
    };
    expect(() => s.appendAcceptedResult(acceptInput)).toThrow('INJECTED_ACCEPT_COMMIT');
    s.hooks.afterFirstCommitWrite = undefined;
    expect(duringPrepared!.operation).toBe('appendAcceptedResult');
    expect(firstWriteAcceptedId).toBe(acceptInput.resultId); // accepted write happened
    expect(firstWriteTaskStatus).toBe('AWAITING_ACCEPTANCE'); // Task write had not happened yet
    expect(firstWriteRevision).toBe(task.revision);
    expect(s.snapshot()).toEqual(before); // all-or-nothing rollback after the fault
    expect(s.getAcceptedByTask('v0617')).toBeUndefined();
    expect(s.getTask('v0617')!.status).toBe('AWAITING_ACCEPTANCE');
    expect(s.getTask('v0617')!.revision).toBe(task.revision);

    // The same legal acceptance still succeeds after the aborted attempts.
    const result = acceptCurrent(s, 'v0617').result;
    expect(s.getTask('v0617')!.status).toBe('ACCEPTED');
    expect(s.getTask('v0617')!.acceptedResultId).toBe(result.resultId);
    expect(s.getAcceptedByTask('v0617')).toEqual(result);
    expectStoreError(
      () => s.transitionTask({ taskId: 'v0617', expectedRevision: s.getTask('v0617')!.revision, to: 'OPEN' }),
      'ILLEGAL_TRANSITION',
    );
    const orphanTask = validTask('v0617_orphan', { status: 'ACCEPTED', acceptedResultId: 'missing_result' });
    const orphanStore = new InMemoryBusinessStore({ tasks: [orphanTask] });
    expect(orphanStore.reconcile('v0617_orphan').kind).toBe('INCONSISTENT');
    expect(isTaskTransitionAllowed('ACCEPTED', 'OPEN')).toBe(false);
    expect(attempt.attemptId).toBeTruthy();
  });

  it('V06-18 — cross-record uniqueness/references enforced by repo, not only Zod', () => {
    const t1 = validTask('same_id');
    const t2 = validTask('same_id');
    expect(ProductionTaskSchema.safeParse(t1).success).toBe(true);
    expect(ProductionTaskSchema.safeParse(t2).success).toBe(true); // Zod alone cannot see the other record
    const s = freshStore();
    s.createTask(taskInput('same_id'));
    expectStoreError(() => s.createTask(taskInput('same_id')), 'DUPLICATE_TASK');
    s.beginAttempt('same_id', { actor: HUMAN });
    const a1 = validAttempt('same_id', 1, { attemptId: 'same_id_attempt_copy' });
    expect(TaskAttemptSchema.safeParse(a1).success).toBe(true);
    expectStoreError(() => s.addAttemptRecord(a1), 'DUPLICATE_ATTEMPT_NO');
    expect(s.getTask('same_id')!.taskId).toBe('same_id');
    expect(t1.taskId).toBe(t2.taskId);
  });

  it('V06-19 — case-count/ID self-check: all 19 V06 case IDs present', () => {
    const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const ids = [...source.matchAll(/\bit\('(V06-\d\d)\b/g)].map((m) => m[1]).sort();
    expect(ids).toEqual(Array.from({ length: 19 }, (_, i) => `V06-${String(i + 1).padStart(2, '0')}`));
    expect(ids).toHaveLength(19);
  });
});
