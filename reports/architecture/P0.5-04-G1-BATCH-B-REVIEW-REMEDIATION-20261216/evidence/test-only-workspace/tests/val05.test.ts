import path from 'node:path';
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  validTask,
  validAttempt,
  validRejection,
  artifact,
  freshStore,
  openWithPending,
  makeAwaiting,
  markFailed,
  markUnknown,
  acceptCurrent,
  expectStoreError,
  HUMAN,
  HUMAN_2,
  HASH_A,
  T1,
} from './helpers';
import { InMemoryBusinessStore, type DeliveryHint, type PreparedCommit, type ReconcileDecision } from '../src/store';
import { ProductionTaskSchema, TaskAttemptSchema } from '../src/model';

function kinds(store: InMemoryBusinessStore, taskIds: string[]) {
  return taskIds.map((id) => store.reconcile(id));
}

function makePocFixture() {
  const store = freshStore();
  const t1 = openWithPending(store, 'poc_t1').taskId;
  const t2 = makeAwaiting(store, 'poc_t2').task.taskId;
  const t3 = makeAwaiting(store, 'poc_t3').task.taskId;
  const accepted3 = acceptCurrent(store, t3);
  const t4 = openWithPending(store, 'poc_t4').taskId;
  markUnknown(store, store.currentAttempt(t4)!.attemptId);
  const t5 = openWithPending(store, 'poc_t5').taskId;
  markFailed(store, store.currentAttempt(t5)!.attemptId);
  store.createTask({
    taskId: 'poc_t6', goal: 'no attempt', inputRefs: [validTask().inputRefs[0]], createdBy: HUMAN,
    priority: 0, createdAt: T1, updatedAt: T1,
  });
  return { store, ids: [t1, t2, t3, t4, t5, 'poc_t6'], accepted3 };
}

describe('VAL-05 — POC cases (isolated in-memory; no production data)', () => {
  it('V05-POC-01 — queue clear matrix: only OPEN+PENDING gets a dispatch hint', () => {
    const { store, ids } = makePocFixture();
    const before = store.snapshot();
    const q: DeliveryHint[] = [];
    for (const id of ids) {
      const d = store.reconcile(id);
      if (d.kind === 'DISPATCH_HINT') q.push({ taskId: id, attemptNo: d.attemptNo });
    }
    expect(q).toEqual([{ taskId: 'poc_t1', attemptNo: 1 }]);
    q.length = 0; // whole stub queue cleared; business state is untouched and rebuilt by Reconcile
    const afterClear = ids.map((id) => store.reconcile(id));
    expect(afterClear[0]).toMatchObject({ kind: 'DISPATCH_HINT', taskId: 'poc_t1', attemptNo: 1 });
    expect(afterClear[1].kind).toBe('AWAITING_ACCEPTANCE');
    expect(afterClear[2].kind).toBe('ALREADY_ACCEPTED');
    expect(afterClear[3].kind).toBe('MANUAL_RECONCILIATION');
    expect(afterClear[4].kind).toBe('RETRY_POLICY_REQUIRED');
    expect(afterClear[5].kind).toBe('NO_ACTION');
    expect(store.snapshot()).toEqual(before); // Reconcile is pure; nothing synthesized from the queue
    expect(store.getAcceptedByTask('poc_t3')?.resultId).toBeTruthy();
    expect(store.getAcceptedByTask('poc_t1')).toBeUndefined();
  });

  it('V05-POC-02 — queue done is not accepted; no acceptance is synthesized', () => {
    const store = freshStore();
    const { attempt } = openWithPending(store, 'done_t1');
    const hint = store.reconcile('done_t1');
    expect(hint.kind).toBe('DISPATCH_HINT');
    const queue = { entries: [{ taskId: 'done_t1', attemptNo: attempt.attemptNo }] as DeliveryHint[] };
    queue.entries.length = 0; // queue done/ack is transport-only; no business action was invoked
    expect(store.getTask('done_t1')!.status).toBe('OPEN');
    expect(store.getAttempt(attempt.attemptId)!.status).toBe('PENDING');
    expect(store.getAcceptedByTask('done_t1')).toBeUndefined();
    expect(store.reconcile('done_t1').kind).toBe('DISPATCH_HINT'); // a done flag not stored as truth
  });

  it('V05-POC-03 — sequential duplicate delivery/request does not duplicate Task/Attempt', () => {
    const store = freshStore();
    const { attempt } = openWithPending(store, 'dupe_t1');
    const before = store.snapshot();
    expect(store.deliverHint({ taskId: 'dupe_t1', attemptNo: attempt.attemptNo }).kind).toBe('DISPATCH_HINT');
    expect(store.deliverHint({ taskId: 'dupe_t1', attemptNo: attempt.attemptNo }).kind).toBe('DISPATCH_HINT');
    expectStoreError(() => store.createTask({ taskId: 'dupe_t1', goal: 'dup', inputRefs: [validTask().inputRefs[0]], createdBy: HUMAN }), 'DUPLICATE_TASK');
    expectStoreError(
      () => store.addAttemptRecord(validAttempt('dupe_t1', 1, { attemptId: 'dupe_attempt_other' })),
      'DUPLICATE_ATTEMPT_NO',
    );
    expect(store.snapshot()).toEqual(before); // failed duplicate operations leave no state; data-level only, not a concurrency claim
  });

  it('V05-POC-04 — orphan queue hint creates no business fact', () => {
    const store = freshStore();
    expect(store.deliverHint({ taskId: 'ghost_task', attemptNo: 1 })).toMatchObject({ kind: 'IGNORED', reason: 'ORPHAN_TASK' });
    expect(store.snapshot()).toEqual({ tasks: [], attempts: [], accepted: [] });
    store.createTask({ taskId: 'no_attempt_task', goal: 'no attempt', inputRefs: [validTask().inputRefs[0]], createdBy: HUMAN });
    const snap = store.snapshot();
    expect(store.deliverHint({ taskId: 'no_attempt_task', attemptNo: 1 })).toMatchObject({ kind: 'IGNORED', reason: 'ORPHAN_ATTEMPT' });
    expect(store.snapshot()).toEqual(snap);
    expect(store.getAcceptedByTask('no_attempt_task')).toBeUndefined();
  });

  it('V05-POC-05 — no earlier queue entry needed: reconcile rebuilds an eligible hint', () => {
    const store = freshStore();
    const { attempt } = openWithPending(store, 'rebuild_t1');
    const d = store.reconcile('rebuild_t1');
    expect(d).toMatchObject({ kind: 'DISPATCH_HINT', taskId: 'rebuild_t1', attemptNo: attempt.attemptNo });
    const t2 = makeAwaiting(store, 'rebuild_t2');
    expect(store.reconcile('rebuild_t2').kind).toBe('AWAITING_ACCEPTANCE');
    const t3 = makeAwaiting(store, 'rebuild_t3');
    acceptCurrent(store, 'rebuild_t3');
    expect(store.reconcile('rebuild_t3').kind).toBe('ALREADY_ACCEPTED');
    expect(t2.attempt.attemptId).toBeTruthy();
    expect(t3.attempt.attemptId).toBeTruthy();
  });

  it('V05-POC-06 — restart: reload serialized business store; queue/cache are not truth', () => {
    const store = freshStore();
    openWithPending(store, 'restart_pending');
    makeAwaiting(store, 'restart_awaiting');
    makeAwaiting(store, 'restart_accepted');
    acceptCurrent(store, 'restart_accepted');
    const before = store.snapshot();
    const reloaded = new InMemoryBusinessStore(JSON.parse(JSON.stringify(before)));
    expect(reloaded.snapshot()).toEqual(before);
    expect(reloaded.getTask('restart_accepted')!.status).toBe('ACCEPTED');
    expect(reloaded.getAcceptedByTask('restart_accepted')).toEqual(store.getAcceptedByTask('restart_accepted'));
    expect(reloaded.reconcile('restart_accepted').kind).toBe('ALREADY_ACCEPTED');
    expect(reloaded.reconcile('restart_pending').kind).toBe('DISPATCH_HINT');
  });

  it('V05-POC-07 — successful attempt is not accepted by QC/human action itself', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'not_accepted');
    expect(task.status).toBe('AWAITING_ACCEPTANCE');
    expect(attempt.status).toBe('SUCCEEDED');
    expect(store.getAcceptedByTask('not_accepted')).toBeUndefined();
    expectStoreError(
      () => store.transitionTask({ taskId: 'not_accepted', expectedRevision: task.revision, to: 'ACCEPTED' }),
      'ACCEPTANCE_REQUIRES_TRANSACTION',
    );
    expect(store.getTask('not_accepted')!.status).toBe('AWAITING_ACCEPTANCE');
    expect(store.getAcceptedByTask('not_accepted')).toBeUndefined();
  });

  it('V05-POC-08 — terminal attempt and attemptNo cannot be mutated/reused', () => {
    const store = freshStore();
    const { attempt } = makeAwaiting(store, 'immutable_task');
    const before = store.getAttempt(attempt.attemptId)!;
    expectStoreError(
      () => store.transitionAttempt({ attemptId: attempt.attemptId, expectedStatus: 'SUCCEEDED', to: 'RUNNING' }),
      'IMMUTABLE_FIELD',
    );
    expectStoreError(
      () => store.addAttemptRecord(validAttempt('immutable_task', attempt.attemptNo, { attemptId: 'reused_no_attempt' })),
      'DUPLICATE_ATTEMPT_NO',
    );
    expect(store.getAttempt(attempt.attemptId)).toEqual(before);
    expect(store.listAttempts('immutable_task')).toHaveLength(1);
  });

  it('V05-POC-09 — prototype uses temp MAICUT_DATA and no network flag', () => {
    const dataDir = process.env.MAICUT_DATA;
    expect(dataDir).toBeTruthy();
    expect(fs.existsSync(dataDir!)).toBe(true);
    const real = fs.realpathSync(dataDir!);
    expect(real).toContain('maicut-batchb-');
    expect(path.resolve(real)).not.toBe(path.resolve('/Users/wang/projects/maicut/data'));
    expect(process.env.NODE_ENV).toBe('test');
    expect(process.env.BATCHB_NETWORK_DISABLED).toBe('1');
    expect(process.env.PORT).toBeUndefined();
  });

  it('V05-POC-10 — R1 positive: repeated Reconcile returns same hint, creates nothing', () => {
    const store = freshStore();
    const { attempt } = openWithPending(store, 'repeat_hint');
    const before = store.snapshot();
    const one = store.reconcile('repeat_hint');
    const two = store.reconcile('repeat_hint');
    expect(one).toMatchObject({ kind: 'DISPATCH_HINT', taskId: 'repeat_hint', attemptNo: attempt.attemptNo });
    expect(two).toEqual(one);
    expect(store.snapshot()).toEqual(before);
    expect(store.listAttempts('repeat_hint')).toHaveLength(1);
  });

  it('V05-POC-11 — R1 negative: no blanket requeue for ineligible states (including inconsistency)', () => {
    const store = freshStore();
    const awaiting = makeAwaiting(store, 'neg_awaiting').task.taskId;
    const accepted = makeAwaiting(store, 'neg_accepted').task.taskId;
    acceptCurrent(store, accepted);
    const unknown = openWithPending(store, 'neg_unknown').taskId;
    markUnknown(store, store.currentAttempt(unknown)!.attemptId);
    const failed = openWithPending(store, 'neg_failed').taskId;
    markFailed(store, store.currentAttempt(failed)!.attemptId);
    const running = openWithPending(store, 'neg_running').taskId;
    store.transitionAttempt({ attemptId: store.currentAttempt(running)!.attemptId, expectedStatus: 'PENDING', to: 'RUNNING' });
    store.createTask({ taskId: 'neg_no_attempt', goal: 'no attempt', inputRefs: [validTask().inputRefs[0]], createdBy: HUMAN });
    const snap = store.snapshot();
    const invalidTask = validTask('neg_inconsistent', { status: 'AWAITING_ACCEPTANCE' });
    const invalidAttempt = validAttempt('neg_inconsistent', 1, { attemptId: 'neg_inconsistent_attempt' });
    const withInvalid = new InMemoryBusinessStore({
      tasks: [...snap.tasks, invalidTask], attempts: [...snap.attempts, invalidAttempt], accepted: snap.accepted,
    });
    const ids = [awaiting, accepted, unknown, failed, running, 'neg_no_attempt', 'neg_inconsistent'];
    const decisions = ids.map((id) => withInvalid.reconcile(id));
    expect(decisions.map((d) => d.kind)).toEqual([
      'AWAITING_ACCEPTANCE', 'ALREADY_ACCEPTED', 'MANUAL_RECONCILIATION', 'RETRY_POLICY_REQUIRED', 'NO_ACTION', 'NO_ACTION', 'INCONSISTENT',
    ]);
    expect(decisions.some((d) => d.kind === 'DISPATCH_HINT')).toBe(false);
    expect(withInvalid.snapshot()).toEqual({ tasks: [...snap.tasks, invalidTask].sort((a, b) => a.taskId.localeCompare(b.taskId)), attempts: [...snap.attempts, invalidAttempt].sort((a, b) => a.taskId.localeCompare(b.taskId) || a.attemptNo - b.attemptNo), accepted: snap.accepted });
  });

  it('V05-POC-12 — explicit retry after FAILED; no retry without decision; UNKNOWN manual only', () => {
    const s1 = freshStore();
    openWithPending(s1, 'failed_t1');
    const f1 = markFailed(s1, s1.currentAttempt('failed_t1')!.attemptId);
    expect(s1.reconcile('failed_t1').kind).toBe('RETRY_POLICY_REQUIRED');
    expect(s1.listAttempts('failed_t1')).toHaveLength(1);
    const oldF = structuredClone(f1);
    const n2 = s1.beginAttempt('failed_t1', { actor: HUMAN, expectedTaskRevision: s1.getTask('failed_t1')!.revision });
    expect(n2.attemptNo).toBe(2);
    expect(n2.status).toBe('PENDING');
    expect(s1.getAttempt(f1.attemptId)).toEqual(oldF);

    const s2 = freshStore();
    openWithPending(s2, 'failed_t2');
    markFailed(s2, s2.currentAttempt('failed_t2')!.attemptId);
    const a = s2.reconcile('failed_t2');
    expect(a.kind).toBe('RETRY_POLICY_REQUIRED');
    expect(s2.reconcile('failed_t2')).toEqual(a);
    expect(s2.listAttempts('failed_t2')).toHaveLength(1);

    const s3 = freshStore();
    openWithPending(s3, 'unknown_t3');
    const u = markUnknown(s3, s3.currentAttempt('unknown_t3')!.attemptId);
    expect(s3.reconcile('unknown_t3').kind).toBe('MANUAL_RECONCILIATION');
    expect(s3.getAttempt(u.attemptId)!.status).toBe('UNKNOWN');
    expect(s3.getAcceptedByTask('unknown_t3')).toBeUndefined();
    expectStoreError(() => s3.beginAttempt('unknown_t3'), 'INVALID_STATE');
    expect(s3.listAttempts('unknown_t3')).toHaveLength(1);
  });
});

describe('VAL-05 — R2 rejection/retry cases V05-RJ-01..12', () => {
  it('V05-RJ-01 — reject: old SUCCEEDED attempt unchanged, explicit record, Task OPEN', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj1');
    const before = store.getAttempt(attempt.attemptId)!;
    const r = store.rejectCurrentCandidate({ taskId: 'rj1', attemptId: attempt.attemptId, actor: HUMAN, reason: 'reject for test', expectedRevision: task.revision });
    expect(r.created).toBe(true);
    expect(r.rejection).toMatchObject({ attemptId: attempt.attemptId, rejectedBy: HUMAN, reason: 'reject for test' });
    expect(store.getTask('rj1')!.status).toBe('OPEN');
    expect(store.getTask('rj1')!.candidateRejections).toHaveLength(1);
    expect(store.getAttempt(attempt.attemptId)).toEqual(before);
    expect(store.getAcceptedByTask('rj1')).toBeUndefined();
    expect(store.listAttempts('rj1')).toHaveLength(1);
  });

  it('V05-RJ-02 — rejection alone never re-enters acceptance/dispatch', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj2');
    const r = store.rejectCurrentCandidate({ taskId: 'rj2', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const d1 = store.reconcile('rj2');
    const d2 = store.reconcile('rj2');
    expect(d1).toMatchObject({ kind: 'REJECTED_AWAITING_RETRY_DECISION', taskId: 'rj2', attemptId: attempt.attemptId });
    expect(d2).toEqual(d1);
    expect(r.created).toBe(true);
    expect(store.listAttempts('rj2')).toHaveLength(1);
    expect(store.getAcceptedByTask('rj2')).toBeUndefined();
  });

  it('V05-RJ-03 — explicit retry creates exactly one new PENDING attempt', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj3');
    const dropped = store.getAttempt(attempt.attemptId)!;
    store.rejectCurrentCandidate({ taskId: 'rj3', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const before = store.getTask('rj3')!;
    const ret = store.retryRejectedCandidate({ taskId: 'rj3', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: before.revision });
    expect(ret.created).toBe(true);
    expect(ret.attempt.attemptNo).toBe(attempt.attemptNo + 1);
    expect(ret.attempt.status).toBe('PENDING');
    expect(ret.attempt.retryOfAttemptId).toBe(attempt.attemptId);
    expect(ret.attempt.createdBy).toEqual(HUMAN);
    expect(store.getTask('rj3')!.status).toBe('OPEN');
    expect(store.getAttempt(attempt.attemptId)).toEqual(dropped);
    expect(store.getTask('rj3')!.candidateRejections).toHaveLength(1);
    expect(store.listAttempts('rj3')).toHaveLength(2);
    expect(store.getAcceptedByTask('rj3')).toBeUndefined();
  });

  it('V05-RJ-04 — only the new PENDING attempt gets a hint', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj4');
    store.rejectCurrentCandidate({ taskId: 'rj4', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const prev = store.getTask('rj4')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj4', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: prev.revision }).attempt;
    const d = store.reconcile('rj4');
    expect(d).toMatchObject({ kind: 'DISPATCH_HINT', taskId: 'rj4', attemptNo: a2.attemptNo });
    expect((d as { attemptNo: number }).attemptNo).not.toBe(attempt.attemptNo);
    expect(store.getAcceptedByTask('rj4')).toBeUndefined();
  });

  it('V05-RJ-05 — repeated reject returns original record without duplicate', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj5');
    const first = store.rejectCurrentCandidate({ taskId: 'rj5', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const revAfter = store.getTask('rj5')!.revision;
    const second = store.rejectCurrentCandidate({ taskId: 'rj5', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    expect(second.created).toBe(false);
    expect(second.rejection).toEqual(first.rejection);
    expect(store.getTask('rj5')!.candidateRejections).toHaveLength(1);
    expect(store.getTask('rj5')!.status).toBe('OPEN');
    expect(store.getTask('rj5')!.revision).toBe(revAfter);
    expect(store.listAttempts('rj5')).toHaveLength(1);
  });

  it('V05-RJ-06 — repeated retry returns original attempt, no duplicate', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj6');
    store.rejectCurrentCandidate({ taskId: 'rj6', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t = store.getTask('rj6')!;
    const first = store.retryRejectedCandidate({ taskId: 'rj6', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision });
    const second = store.retryRejectedCandidate({ taskId: 'rj6', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision });
    expect(second.created).toBe(false);
    expect(second.attempt).toEqual(first.attempt);
    expect(store.listAttempts('rj6')).toHaveLength(2);
  });

  it('V05-RJ-07 — retry atomicity: preparation and commit faults leave no partial state; later retry succeeds', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj7');
    store.rejectCurrentCandidate({ taskId: 'rj7', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t = store.getTask('rj7')!;
    const beforeFaults = store.snapshot();

    // Earlier guard-stage fault is retained (it is not the atomicity proof by itself).
    store.hooks.afterInitialChecks = () => { throw new Error('INJECTED_EARLY'); };
    expect(() => store.retryRejectedCandidate({ taskId: 'rj7', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision })).toThrow('INJECTED_EARLY');
    store.hooks.afterInitialChecks = undefined;
    expect(store.snapshot()).toEqual(beforeFaults);

    // All construction/validation finished BEFORE this hook: both resulting objects are fully valid here.
    let prepared: PreparedCommit | undefined;
    let snapshotInsideHook: ReturnType<InMemoryBusinessStore['snapshot']> | undefined;
    store.hooks.beforeCommit = (p) => { prepared = p; snapshotInsideHook = store.snapshot(); throw new Error('INJECTED_BEFORE_COMMIT'); };
    expect(() => store.retryRejectedCandidate({ taskId: 'rj7', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision })).toThrow('INJECTED_BEFORE_COMMIT');
    store.hooks.beforeCommit = undefined;
    expect(prepared!.operation).toBe('retryRejectedCandidate');
    expect(prepared!.attempt!.attemptNo).toBe(2);
    expect(prepared!.attempt!.status).toBe('PENDING');
    expect(prepared!.attempt!.retryOfAttemptId).toBe(attempt.attemptId);
    expect(prepared!.task.status).toBe('OPEN');
    expect(prepared!.task.revision).toBe(t.revision + 1);
    expect(prepared!.task.candidateRejections).toHaveLength(1);
    expect(TaskAttemptSchema.safeParse(prepared!.attempt).success).toBe(true);
    expect(ProductionTaskSchema.safeParse(prepared!.task).success).toBe(true);
    expect(snapshotInsideHook).toEqual(beforeFaults); // no first write happened before the preparation-complete hook
    expect(store.snapshot()).toEqual(beforeFaults);
    expect(store.listAttempts('rj7')).toHaveLength(1);
    expect(store.getTask('rj7')!.status).toBe('OPEN');
    expect(store.getTask('rj7')!.candidateRejections).toHaveLength(1);
    expect(store.getTask('rj7')!.revision).toBe(t.revision);
    expect(store.reconcile('rj7').kind).toBe('REJECTED_AWAITING_RETRY_DECISION');
    expect(store.getAcceptedByTask('rj7')).toBeUndefined();

    // A failure after the first of the two commit writes must roll BOTH maps back (not just a pre-write throw).
    let duringPrepared: PreparedCommit | undefined;
    let firstWriteAttempts = -1;
    let firstWriteRevision = -1;
    store.hooks.afterFirstCommitWrite = (p) => {
      duringPrepared = p;
      firstWriteAttempts = store.listAttempts('rj7').length; // first write is visible here
      firstWriteRevision = store.getTask('rj7')!.revision;
      throw new Error('INJECTED_DURING_COMMIT');
    };
    expect(() => store.retryRejectedCandidate({ taskId: 'rj7', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision })).toThrow('INJECTED_DURING_COMMIT');
    store.hooks.afterFirstCommitWrite = undefined;
    expect(duringPrepared!.operation).toBe('retryRejectedCandidate');
    expect(firstWriteAttempts).toBe(2); // attempt write happened, then the injected fault fired
    expect(firstWriteRevision).toBe(t.revision); // Task write had not happened yet
    expect(store.snapshot()).toEqual(beforeFaults); // but both maps are rolled back after the fault
    expect(store.listAttempts('rj7')).toHaveLength(1);
    expect(store.getTask('rj7')!.revision).toBe(t.revision);
    expect(store.getTask('rj7')!.candidateRejections).toHaveLength(1);
    expect(store.reconcile('rj7').kind).toBe('REJECTED_AWAITING_RETRY_DECISION');

    const later = store.retryRejectedCandidate({ taskId: 'rj7', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision });
    expect(later.created).toBe(true);
    expect(later.attempt.attemptNo).toBe(2);
    expect(store.listAttempts('rj7')).toHaveLength(2);
    expect(store.getTask('rj7')!.revision).toBe(t.revision + 1);
    expect(store.getAcceptedByTask('rj7')).toBeUndefined();
  });

  it('V05-RJ-08 — new attempt SUCCEEDED gives independent acceptance path', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj8');
    store.rejectCurrentCandidate({ taskId: 'rj8', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t1 = store.getTask('rj8')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj8', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t1.revision }).attempt;
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: artifact('b') } });
    const open = store.getTask('rj8')!;
    store.transitionTask({ taskId: 'rj8', expectedRevision: open.revision, to: 'AWAITING_ACCEPTANCE' });
    const d = store.reconcile('rj8');
    expect(d).toMatchObject({ kind: 'AWAITING_ACCEPTANCE', taskId: 'rj8', attemptId: a2.attemptId });
    expect(store.getTask('rj8')!.candidateRejections).toHaveLength(1);
    expect(store.getTask('rj8')!.candidateRejections[0].attemptId).toBe(attempt.attemptId);
    expect(store.getAcceptedByTask('rj8')).toBeUndefined();
  });

  it('V05-RJ-09 — old SUCCEEDED vs newer attempt: only newest is current', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj9');
    store.rejectCurrentCandidate({ taskId: 'rj9', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t = store.getTask('rj9')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj9', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision }).attempt;
    const d = store.reconcile('rj9');
    expect(d).toMatchObject({ kind: 'DISPATCH_HINT', taskId: 'rj9', attemptNo: a2.attemptNo });
    expect(store.listAttempts('rj9')).toHaveLength(2);
    expect(store.getAttempt(attempt.attemptId)!.status).toBe('SUCCEEDED');
  });

  it('V05-RJ-10 — new attempt FAILED → retry policy required, old attempt not reused', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj10');
    store.rejectCurrentCandidate({ taskId: 'rj10', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t = store.getTask('rj10')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj10', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision }).attempt;
    markFailed(store, a2.attemptId);
    expect(store.reconcile('rj10')).toMatchObject({ kind: 'RETRY_POLICY_REQUIRED', attemptId: a2.attemptId });
    expect(store.listAttempts('rj10')).toHaveLength(2);
    expect(store.getAcceptedByTask('rj10')).toBeUndefined();
  });

  it('V05-RJ-11 — invalid reject/retry operations reject without side effects', () => {
    const s1 = freshStore();
    openWithPending(s1, 'rj11_open');
    const tOpen = s1.getTask('rj11_open')!;
    const snap1 = s1.snapshot();
    expectStoreError(
      () => s1.rejectCurrentCandidate({ taskId: 'rj11_open', attemptId: s1.currentAttempt('rj11_open')!.attemptId, actor: HUMAN, expectedRevision: tOpen.revision }),
      'INVALID_STATE',
    );
    expect(s1.snapshot()).toEqual(snap1);

    const s2 = freshStore();
    const awaiting = makeAwaiting(s2, 'rj11_awaiting');
    const snap2 = s2.snapshot();
    expectStoreError(
      () => s2.retryRejectedCandidate({ taskId: 'rj11_awaiting', retryOfAttemptId: awaiting.attempt.attemptId, actor: HUMAN, expectedRevision: awaiting.task.revision }),
      'INVALID_STATE',
    );
    expect(s2.snapshot()).toEqual(snap2);
    expect(s2.getTask('rj11_awaiting')!.candidateRejections).toHaveLength(0);
    expect(s2.listAttempts('rj11_awaiting')).toHaveLength(1);
    expect(s2.getAcceptedByTask('rj11_awaiting')).toBeUndefined();
  });

  it('V05-RJ-12 — multiple rejection/retry cycles monotonic, old records persist', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj12');
    store.rejectCurrentCandidate({ taskId: 'rj12', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t1 = store.getTask('rj12')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj12', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t1.revision }).attempt;
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: artifact('b') } });
    const t2 = store.getTask('rj12')!;
    store.transitionTask({ taskId: 'rj12', expectedRevision: t2.revision, to: 'AWAITING_ACCEPTANCE' });
    const t3 = store.getTask('rj12')!;
    store.rejectCurrentCandidate({ taskId: 'rj12', attemptId: a2.attemptId, actor: HUMAN, expectedRevision: t3.revision });
    const t4 = store.getTask('rj12')!;
    const a3 = store.retryRejectedCandidate({ taskId: 'rj12', retryOfAttemptId: a2.attemptId, actor: HUMAN, expectedRevision: t4.revision }).attempt;
    expect(store.getTask('rj12')!.candidateRejections.map((r) => r.attemptId)).toEqual([attempt.attemptId, a2.attemptId]);
    expect(a3.attemptNo).toBe(a2.attemptNo + 1);
    expect(a3.status).toBe('PENDING');
    expect(a3.retryOfAttemptId).toBe(a2.attemptId);
    expect(store.getAttempt(attempt.attemptId)!.status).toBe('SUCCEEDED');
    expect(store.getAttempt(a2.attemptId)!.status).toBe('SUCCEEDED');
    expect(store.getAcceptedByTask('rj12')).toBeUndefined();
  });
});

describe('VAL-05 — R3 idempotent-replay cases V05-RJ-13..19', () => {
  it('V05-RJ-13 — reject replay after OPEN/revision change returns original CandidateRejection', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj13');
    const r0 = task.revision;
    const first = store.rejectCurrentCandidate({ taskId: 'rj13', attemptId: attempt.attemptId, actor: HUMAN, reason: 'reject once', expectedRevision: r0 });
    const after = store.getTask('rj13')!;
    expect(after.status).toBe('OPEN');
    expect(after.revision).not.toBe(r0);
    const snap = store.snapshot();
    const replay = store.rejectCurrentCandidate({ taskId: 'rj13', attemptId: attempt.attemptId, actor: HUMAN, reason: 'reject once', expectedRevision: r0 });
    expect(replay.created).toBe(false);
    expect(replay.rejection).toEqual(first.rejection);
    expect(store.snapshot()).toEqual(snap);
    const replayCurrentRev = store.rejectCurrentCandidate({ taskId: 'rj13', attemptId: attempt.attemptId, actor: HUMAN, reason: 'reject once', expectedRevision: after.revision });
    expect(replayCurrentRev.rejection).toEqual(first.rejection);
  });

  it('V05-RJ-14 — retry replay after old attempt no longer current returns original TaskAttempt', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj14');
    store.rejectCurrentCandidate({ taskId: 'rj14', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const rRetry = store.getTask('rj14')!.revision;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj14', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: rRetry }).attempt;
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    store.transitionAttempt({ attemptId: a2.attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: artifact('b') } });
    const beforeReplay = store.snapshot();
    expect(store.currentAttempt('rj14')!.attemptId).not.toBe(attempt.attemptId);
    const a2Current = store.getAttempt(a2.attemptId)!;
    expect(a2Current.status).toBe('SUCCEEDED');
    const replay = store.retryRejectedCandidate({ taskId: 'rj14', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: rRetry });
    expect(replay.created).toBe(false);
    expect(replay.attempt.attemptId).toBe(a2.attemptId);
    expect(replay.attempt.attemptNo).toBe(a2.attemptNo);
    expect(replay.attempt).toEqual(a2Current);
    expect(store.snapshot()).toEqual(beforeReplay);
  });

  it('V05-RJ-15 — repeat reject replays never duplicate CandidateRejection or mutate state', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj15');
    const r0 = task.revision;
    const first = store.rejectCurrentCandidate({ taskId: 'rj15', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: r0 });
    const snap = store.snapshot();
    const rev = store.getTask('rj15')!.revision;
    for (let i = 0; i < 3; i++) {
      const rr = store.rejectCurrentCandidate({ taskId: 'rj15', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: r0 });
      expect(rr.created).toBe(false);
      expect(rr.rejection.rejectionId).toBe(first.rejection.rejectionId);
    }
    expect(store.getTask('rj15')!.candidateRejections).toHaveLength(1);
    expect(store.getTask('rj15')!.revision).toBe(rev);
    expect(store.snapshot()).toEqual(snap);
  });

  it('V05-RJ-16 — repeat retry replays never duplicate TaskAttempt', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj16');
    store.rejectCurrentCandidate({ taskId: 'rj16', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    const t = store.getTask('rj16')!;
    const first = store.retryRejectedCandidate({ taskId: 'rj16', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision });
    const snap = store.snapshot();
    for (let i = 0; i < 3; i++) {
      const rr = store.retryRejectedCandidate({ taskId: 'rj16', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t.revision });
      expect(rr.created).toBe(false);
      expect(rr.attempt.attemptId).toBe(first.attempt.attemptId);
    }
    expect(store.listAttempts('rj16')).toHaveLength(2);
    expect(store.snapshot()).toEqual(snap);
  });

  it('V05-RJ-17 — same key with conflicting request fields gives IDEMPOTENCY_CONFLICT, no overwrite', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj17');
    const first = store.rejectCurrentCandidate({ taskId: 'rj17', attemptId: attempt.attemptId, actor: HUMAN, reason: 'original reason', expectedRevision: task.revision });
    const t1 = store.getTask('rj17')!;
    const a2 = store.retryRejectedCandidate({ taskId: 'rj17', retryOfAttemptId: attempt.attemptId, actor: HUMAN, expectedRevision: t1.revision }).attempt;
    const snap = store.snapshot();
    expectStoreError(
      () => store.rejectCurrentCandidate({ taskId: 'rj17', attemptId: attempt.attemptId, actor: HUMAN_2, reason: 'original reason', expectedRevision: t1.revision }),
      'IDEMPOTENCY_CONFLICT',
    );
    expectStoreError(
      () => store.rejectCurrentCandidate({ taskId: 'rj17', attemptId: attempt.attemptId, actor: HUMAN, reason: 'different reason', expectedRevision: t1.revision }),
      'IDEMPOTENCY_CONFLICT',
    );
    expectStoreError(
      () => store.retryRejectedCandidate({ taskId: 'rj17', retryOfAttemptId: attempt.attemptId, actor: HUMAN_2, expectedRevision: t1.revision }),
      'IDEMPOTENCY_CONFLICT',
    );
    expect(store.snapshot()).toEqual(snap);
    expect(store.getTask('rj17')!.candidateRejections).toEqual([first.rejection]);
    expect(store.getAttempt(a2.attemptId)!.createdBy).toEqual(HUMAN);
  });

  it('V05-RJ-18 — normal first operation still enforces expectedRevision and business guards', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj18');
    const snap = store.snapshot();
    expectStoreError(
      () => store.rejectCurrentCandidate({ taskId: 'rj18', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision - 1 }),
      'STALE_REVISION',
    );
    expect(store.snapshot()).toEqual(snap);
    expect(store.getTask('rj18')!.candidateRejections).toHaveLength(0);
    const ok = store.rejectCurrentCandidate({ taskId: 'rj18', attemptId: attempt.attemptId, actor: HUMAN, expectedRevision: task.revision });
    expect(ok.created).toBe(true);

    const s2 = freshStore();
    openWithPending(s2, 'rj18_open');
    const t2 = s2.getTask('rj18_open')!;
    const a2 = s2.currentAttempt('rj18_open')!;
    const snap2 = s2.snapshot();
    expectStoreError(
      () => s2.rejectCurrentCandidate({ taskId: 'rj18_open', attemptId: a2.attemptId, actor: HUMAN, expectedRevision: t2.revision }),
      'INVALID_STATE',
    );
    expect(s2.snapshot()).toEqual(snap2);
  });

  it('V05-RJ-19 — write-time key recheck returns existing result instead of duplicating', () => {
    const store = freshStore();
    const { task, attempt } = makeAwaiting(store, 'rj19');
    const input = { taskId: 'rj19', attemptId: attempt.attemptId, actor: HUMAN, reason: 'race sim', expectedRevision: task.revision };
    let hookCalls = 0;
    let inner: { rejection: { rejectionId: string }; created: boolean } | undefined;
    store.hooks.afterInitialChecks = (op) => {
      if (op === 'rejectCurrentCandidate' && hookCalls === 0) {
        hookCalls += 1;
        inner = store.rejectCurrentCandidate(input);
      }
    };
    const outer = store.rejectCurrentCandidate(input);
    store.hooks.afterInitialChecks = undefined;
    expect(inner?.created).toBe(true);
    expect(outer.created).toBe(false);
    expect(outer.rejection.rejectionId).toBe(inner!.rejection.rejectionId);
    expect(store.getTask('rj19')!.candidateRejections).toHaveLength(1);

    const s2 = freshStore();
    const aw2 = makeAwaiting(s2, 'rj19b');
    s2.rejectCurrentCandidate({ taskId: 'rj19b', attemptId: aw2.attempt.attemptId, actor: HUMAN, expectedRevision: aw2.task.revision });
    const t = s2.getTask('rj19b')!;
    const retryInput = { taskId: 'rj19b', retryOfAttemptId: aw2.attempt.attemptId, actor: HUMAN, expectedRevision: t.revision };
    let called = false;
    let inner2: { attempt: { attemptId: string }; created: boolean } | undefined;
    s2.hooks.afterInitialChecks = (op) => {
      if (op === 'retryRejectedCandidate' && !called) {
        called = true;
        inner2 = s2.retryRejectedCandidate(retryInput);
      }
    };
    const outer2 = s2.retryRejectedCandidate(retryInput);
    s2.hooks.afterInitialChecks = undefined;
    expect(inner2?.created).toBe(true);
    expect(outer2.created).toBe(false);
    expect(outer2.attempt.attemptId).toBe(inner2!.attempt.attemptId);
    expect(s2.listAttempts('rj19b')).toHaveLength(2);
  });
});
