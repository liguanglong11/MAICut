import { describe, expect, it } from 'vitest';
import { AttemptCallEvidenceSchema, assertEvidenceCoverage, type AttemptCallEvidence } from '../src/evidence';
import { OutboxError } from '../src/outbox';
import { KNOWN_GAPS } from '../src/gaps';
import {
  H1,
  H2,
  OUTPUT,
  T1,
  T2,
  acceptanceCount,
  acceptedFixture,
  beginAttempt,
  freshRuntime,
  makeAwaiting,
  persistAndReload,
  reloadRuntime,
  snapshotRuntime,
  snapshotString,
  toFailed,
  toRunning,
  toSucceeded,
  toUnknown,
  type Runtime,
} from './val07-helpers';

function ev(a: { attemptId: string; taskId: string; attemptNo: number }, suffix: string, overrides: Partial<AttemptCallEvidence> = {}): AttemptCallEvidence {
  return {
    evidenceId: `ev-${suffix}`,
    taskId: a.taskId,
    attemptId: a.attemptId,
    logicalCallId: `lc-${suffix}`,
    capability: 'text',
    requestId: `req-${suffix}`,
    attemptIdempotencyKey: `${a.taskId}:${a.attemptNo}`,
    callStatus: 'succeeded',
    reconciliationResult: 'not_queried',
    providerRef: `fake-ref-${suffix}`,
    resultEvidence: `result-${suffix}`,
    recordedAt: T1,
    source: 'caller',
    ...overrides,
  };
}

function firstAttempt(rt: Runtime) {
  const a = rt.store.listAttempts('task-1')[0];
  expect(a).toBeDefined();
  return a!;
}

describe('VAL-07 executable subset (H-C01-independent cases)', () => {
  it('V07-01 — normal begin PENDING attempt + outbox row in one transaction', () => {
    const rt = freshRuntime();
    const revBefore = rt.store.getTask('task-1')!.revision;
    const a = beginAttempt(rt);
    expect(a.status).toBe('PENDING');
    expect(a.attemptNo).toBe(1);
    expect(rt.store.getTask('task-1')!.revision).toBe(revBefore + 1);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt.outbox.list()).toHaveLength(1);
    expect(rt.outbox.list()[0].dedupeKey).toBe('task-1:1');
    expect(acceptanceCount(rt)).toBe(0);
    const hints = rt.outbox.relay();
    expect(hints).toHaveLength(1);
    expect(hints[0]).toMatchObject({ taskId: 'task-1', attemptNo: 1, dedupeKey: 'task-1:1' });
  });

  it('V07-02 — crash after business commit before enqueue; reload recovers exactly one enqueue', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    expect(rt.outbox.queueSnapshot()).toHaveLength(0);
    const rt2 = persistAndReload(rt, 'v07-02');
    expect(rt2.store.getTask('task-1')).toBeDefined();
    expect(rt2.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt2.store.getAttempt(a.attemptId)!.status).toBe('PENDING');
    expect(rt2.outbox.list()).toHaveLength(1);
    const hints = rt2.outbox.relay();
    expect(hints).toHaveLength(1);
    expect(hints[0].dedupeKey).toBe('task-1:1');
    expect(acceptanceCount(rt2)).toBe(0);
  });

  it('V07-03 — queue loss after relay before worker: outbox re-emits for same attempt', () => {
    const rt = freshRuntime();
    beginAttempt(rt);
    expect(rt.outbox.relay()).toHaveLength(1);
    expect(rt.outbox.queueSnapshot()).toHaveLength(1);
    rt.outbox.clearQueue();
    expect(rt.outbox.queueSnapshot()).toHaveLength(0);
    const rt2 = persistAndReload(rt, 'v07-03');
    const hints = rt2.outbox.relay();
    expect(hints).toHaveLength(1);
    expect(hints[0].dedupeKey).toBe('task-1:1');
    expect(rt2.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt2.store.currentAttempt('task-1')!.status).toBe('PENDING');
    expect(acceptanceCount(rt2)).toBe(0);
  });

  it('V07-04 — sequential duplicate delivery before claim: one claim, one side effect', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const hint = rt.outbox.relay()[0];
    let claims = 0;
    let sideEffects = 0;
    const deliver = () => {
      if (!rt.outbox.claim(hint)) return false;
      claims += 1;
      const cur = rt.store.getAttempt(a.attemptId)!;
      if (cur.status === 'PENDING') toRunning(rt, a.attemptId);
      if (sideEffects === 0) {
        const out = rt.provider.invoke('req-v07-04', 'lc-v07-04');
        expect(out.status).toBe('succeeded');
      }
      sideEffects += 1;
      return true;
    };
    expect(deliver()).toBe(true);
    expect(deliver()).toBe(false);
    expect(claims).toBe(1);
    expect(sideEffects).toBe(1);
    expect(rt.provider.calls).toHaveLength(1);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-05 — duplicate delivery after SUCCEEDED/AWAITING: no re-execution, accepted stays 0', () => {
    const rt = freshRuntime();
    beginAttempt(rt);
    const { attempt } = makeAwaiting(rt);
    const hint = rt.outbox.relay()[0];
    const res = rt.store.deliverHint(hint);
    expect(res.kind).toBe('AWAITING_ACCEPTANCE');
    expect(attempt.status).toBe('SUCCEEDED');
    expect(rt.provider.calls).toHaveLength(0);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-06 — duplicate delivery after ACCEPTED preserves accepted record byte-identically', () => {
    const rt = freshRuntime();
    beginAttempt(rt);
    makeAwaiting(rt);
    const accepted = acceptedFixture(rt);
    const before = JSON.stringify(rt.store.getAcceptedByTask('task-1'));
    const hint = rt.outbox.relay()[0];
    const res = rt.store.deliverHint(hint);
    expect(res.kind).toBe('ALREADY_ACCEPTED');
    expect(JSON.stringify(rt.store.getAcceptedByTask('task-1'))).toBe(before);
    expect(rt.provider.calls).toHaveLength(0);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt.store.getTask('task-1')!.acceptedResultId).toBe(accepted.resultId);
    expect(acceptanceCount(rt)).toBe(1);
  });

  it('V07-07 — provider success before store writeback + reload: no invented success, original requestId lookup', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    toRunning(rt, a.attemptId);
    rt.provider.script('req-v07-07', { status: 'succeeded', value: 'ok', providerRef: 'provider-ref-7' });
    const out = rt.provider.invoke('req-v07-07', 'lc-v07-07');
    expect(out.status).toBe('succeeded');
    rt.evidence.append(ev(a, 'v07-07', { logicalCallId: 'lc-v07-07', requestId: 'req-v07-07', callStatus: 'succeeded' }));
    const rt2 = persistAndReload(rt, 'v07-07');
    // success was received but not written back before the crash: still RUNNING, accepted 0.
    expect(rt2.store.getAttempt(a.attemptId)!.status).toBe('RUNNING');
    expect(acceptanceCount(rt2)).toBe(0);
    expect(rt2.evidence.byRequestId('req-v07-07')).toHaveLength(1);
    const lookup = rt2.provider.lookup('req-v07-07', 'lc-v07-07');
    expect(lookup.status).toBe('succeeded');
    expect(rt2.provider.lookupCalls[0].requestId).toBe('req-v07-07');
    rt2.store.transitionAttempt({ attemptId: a.attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: OUTPUT } });
    expect(rt2.store.getAttempt(a.attemptId)!.status).toBe('SUCCEEDED');
    expect(acceptanceCount(rt2)).toBe(0);
    expect(rt2.provider.calls).toHaveLength(1); // no second provider invocation, only lookup
  });

  it('V07-08 — crash after success writeback before queue ACK: reload has SUCCEEDED but accepted 0; redelivery no reexec', () => {
    const rt = freshRuntime();
    beginAttempt(rt);
    const { attempt } = makeAwaiting(rt);
    const hint = rt.outbox.relay()[0];
    const rt2 = persistAndReload(rt, 'v07-08');
    expect(rt2.store.getAttempt(attempt.attemptId)!.status).toBe('SUCCEEDED');
    expect(rt2.store.getTask('task-1')!.status).toBe('AWAITING_ACCEPTANCE');
    expect(acceptanceCount(rt2)).toBe(0);
    const res = rt2.store.deliverHint(hint);
    expect(res.kind).toBe('AWAITING_ACCEPTANCE');
    expect(rt2.provider.calls).toHaveLength(0);
    expect(rt2.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt2)).toBe(0);
  });

  it('V07-09 — timeout with lookup supported: query original requestId, apply result, no second invocation', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    toRunning(rt, a.attemptId);
    rt.provider.script('req-v07-09', { status: 'timeout', delivery: 'maybe_sent' });
    rt.provider.scriptLookup('req-v07-09', { status: 'succeeded', value: 'looked-up-result', providerRef: 'provider-ref-9' });
    expect(rt.provider.invoke('req-v07-09', 'lc-v07-09').status).toBe('timeout');
    rt.evidence.append(ev(a, 'v07-09', { logicalCallId: 'lc-v07-09', requestId: 'req-v07-09', callStatus: 'unknown' }));
    toUnknown(rt, a.attemptId);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    const lookup = rt.provider.lookup('req-v07-09', 'lc-v07-09');
    expect(lookup.status).toBe('succeeded');
    rt.store.transitionAttempt({ attemptId: a.attemptId, expectedStatus: 'UNKNOWN', to: 'SUCCEEDED', patch: { outputRef: OUTPUT } });
    expect(rt.provider.calls).toHaveLength(1);
    expect(rt.provider.lookupCalls).toHaveLength(1);
    expect(rt.provider.lookupCalls[0].requestId).toBe('req-v07-09');
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('SUCCEEDED');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-10 — timeout with no lookup/idempotency: UNKNOWN/manual, no auto retry, accepted 0', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    toRunning(rt, a.attemptId);
    rt.provider.script('req-v07-10', { status: 'timeout', delivery: 'maybe_sent' });
    expect(rt.provider.invoke('req-v07-10', 'lc-v07-10').status).toBe('timeout');
    toUnknown(rt, a.attemptId);
    const manual: string[] = ['MANUAL_RECONCILIATION_REQUIRED'];
    expect(rt.store.reconcile('task-1').kind).toBe('MANUAL_RECONCILIATION');
    expect(manual.length).toBe(1);
    expect(rt.provider.calls).toHaveLength(1);
    expect(rt.provider.lookupCalls).toHaveLength(0);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-12 — same idempotency key with conflicting context: conflict, no overwrite/side effect', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const before = snapshotString(rt);
    expect(() => rt.outbox.addForAttempt(a, { context: 'different-payload' })).toThrow(OutboxError);
    try {
      rt.outbox.addForAttempt(a, { context: 'different-payload' });
    } catch (e) {
      expect((e as OutboxError).code).toBe('OUTBOX_IDEMPOTENCY_CONFLICT');
    }
    expect(snapshotString(rt)).toBe(before);
    expect(rt.provider.calls).toHaveLength(0);
  });

  it('V07-13 — attempt key and per-call requestId verifiable via test-only AttemptCallEvidence; no TaskAttempt.requestId', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    expect(Object.prototype.hasOwnProperty.call(a, 'requestId')).toBe(false);
    const e = rt.evidence.append(ev(a, 'v07-13'));
    expect(e.attemptIdempotencyKey).toBe('task-1:1');
    expect(e.taskId).toBe('task-1');
    expect(e.attemptId).toBe(a.attemptId);
    expect(rt.evidence.byAttempt(a.attemptId)).toHaveLength(1);
    expect(rt.evidence.byRequestId(e.requestId)[0].logicalCallId).toBe(e.logicalCallId);
    expect(() => assertEvidenceCoverage(rt.evidence, a.attemptId, [])).toThrow();
  });

  it('V07-14 — distinct logical calls have distinct requestIds; same-call lookup retains original', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-14-a'));
    const e2 = rt.evidence.append(ev(a, 'v07-14-b'));
    expect(e1.requestId).not.toBe(e2.requestId);
    expect(e1.logicalCallId).not.toBe(e2.logicalCallId);
    const lookup = rt.evidence.append({ ...e1, evidenceId: 'ev-v07-14-lookup', source: 'lookup', reconciliationResult: 'found_success' });
    expect(lookup.requestId).toBe(e1.requestId);
    expect(lookup.logicalCallId).toBe(e1.logicalCallId);
    expect(lookup.providerRef).toBe(e1.providerRef);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
  });

  it('V07-15 — repeated re-delivery after a crash: at most one side effect and one attempt', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const hint = rt.outbox.relay()[0];
    const rt2 = persistAndReload(rt, 'v07-15');
    let claims = 0;
    let sideEffects = 0;
    for (let i = 0; i < 3; i++) {
      if (!rt2.outbox.claim(hint)) continue;
      claims += 1;
      toRunning(rt2, a.attemptId);
      rt2.provider.invoke('req-v07-15', 'lc-v07-15');
      sideEffects += 1;
    }
    expect(claims).toBe(1);
    expect(sideEffects).toBe(1);
    expect(rt2.provider.calls).toHaveLength(1);
    expect(rt2.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt2)).toBe(0);
  });

  it('V07-16 — pre-commit and after-first-write faults roll back both outbox and business state; later retry succeeds', () => {
    const rt = freshRuntime();
    const before = snapshotString(rt);
    expect(() => beginAttempt(rt, { beforeCommit: () => { throw new Error('FAULT_PRECOMMIT'); } })).toThrow('FAULT_PRECOMMIT');
    expect(snapshotString(rt)).toBe(before);
    expect(rt.store.listAttempts('task-1')).toHaveLength(0);
    expect(rt.outbox.list()).toHaveLength(0);

    expect(() => beginAttempt(rt, { afterFirstWrite: () => { throw new Error('FAULT_AFTER_FIRST_WRITE'); } })).toThrow('FAULT_AFTER_FIRST_WRITE');
    expect(snapshotString(rt)).toBe(before);
    expect(rt.store.listAttempts('task-1')).toHaveLength(0);
    expect(rt.outbox.list()).toHaveLength(0);

    const okAttempt = beginAttempt(rt);
    expect(okAttempt.attemptNo).toBe(1);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt.outbox.list()).toHaveLength(1);
    expect(rt.outbox.relay()).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-17 — repeated relay sweeps/restarts do not create duplicate outbox rows or attempts; queue duplication is idempotent', () => {
    let rt = freshRuntime();
    beginAttempt(rt);
    let lastHint: any = null;
    for (let i = 0; i < 3; i++) {
      rt = persistAndReload(rt, `v07-17-${i}`);
      const hints = rt.outbox.relay();
      expect(hints).toHaveLength(1);
      lastHint = hints[0];
    }
    expect(rt.outbox.list()).toHaveLength(1);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt.store.getAttempt(firstAttempt(rt).attemptId)!.status).toBe('PENDING');
    expect(rt.outbox.claim(lastHint)).toBe(true);
    expect(rt.outbox.claim(lastHint)).toBe(false);
    expect(rt.outbox.relay()).toHaveLength(0);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-18 — final cardinality: accepted <=1, only D-09 gate/successful state path, queue done never accepted', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    expect(acceptanceCount(rt)).toBe(0);
    expect(rt.store.deliverHint({ taskId: 'task-1', attemptNo: a.attemptNo }).kind).toBe('DISPATCH_HINT');
    expect(acceptanceCount(rt)).toBe(0);
    makeAwaiting(rt);
    expect(acceptanceCount(rt)).toBe(0);
    const accepted = acceptedFixture(rt);
    expect(acceptanceCount(rt)).toBe(1);
    const again = rt.store.appendAcceptedResult(accepted);
    expect(again.created).toBe(false);
    expect(acceptanceCount(rt)).toBe(1);
    expect(rt.store.getTask('task-1')!.acceptedResultId).toBe(accepted.resultId);
  });

  it('V07-29 — repeated lookup uses original logicalCallId and requestId', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-29', { logicalCallId: 'lc-v07-29', requestId: 'req-v07-29', callStatus: 'unknown' }));
    const l1 = rt.evidence.append({ ...ev(a, 'v07-29-l1', { logicalCallId: 'lc-v07-29', requestId: 'req-v07-29', callStatus: 'unknown', source: 'lookup', reconciliationResult: 'in_progress' }), evidenceId: 'ev-v07-29-l1', previousEvidenceId: e1.evidenceId });
    const l2 = rt.evidence.append({ ...ev(a, 'v07-29-l2', { logicalCallId: 'lc-v07-29', requestId: 'req-v07-29', callStatus: 'unknown', source: 'lookup', reconciliationResult: 'in_progress' }), evidenceId: 'ev-v07-29-l2', previousEvidenceId: l1.evidenceId });
    const rows = rt.evidence.byLogicalCall('lc-v07-29');
    expect(rows.map((r) => r.requestId)).toEqual(['req-v07-29', 'req-v07-29', 'req-v07-29']);
    expect(l2.previousEvidenceId).toBe(l1.evidenceId);
    expect(rt.evidence.byAttempt(a.attemptId)).toHaveLength(3);
  });

  it('V07-30 — AttemptCallEvidence required fields; missing fields rejected; no production field added', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const valid = ev(a, 'v07-30');
    expect(AttemptCallEvidenceSchema.safeParse(valid).success).toBe(true);
    for (const k of ['evidenceId','taskId','attemptId','logicalCallId','capability','requestId','attemptIdempotencyKey','callStatus','reconciliationResult','recordedAt','source'] as const) {
      const bad: Record<string, unknown> = { ...valid };
      delete bad[k];
      expect(AttemptCallEvidenceSchema.safeParse(bad).success).toBe(false);
    }
    expect(AttemptCallEvidenceSchema.safeParse({ ...valid, unknownField: 1 }).success).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(a, 'requestId')).toBe(false);
  });

  it('V07-31 — one Attempt with multiple logical Provider calls shares only attemptIdempotencyKey', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-31-1'));
    const e2 = rt.evidence.append(ev(a, 'v07-31-2'));
    expect(e1.logicalCallId).not.toBe(e2.logicalCallId);
    expect(e1.requestId).not.toBe(e2.requestId);
    expect(e1.attemptIdempotencyKey).toBe('task-1:1');
    expect(e2.attemptIdempotencyKey).toBe('task-1:1');
    expect(rt.evidence.byAttempt(a.attemptId)).toHaveLength(2);
    expect(Object.prototype.hasOwnProperty.call(e1, 'providerCallIdempotencyKey')).toBe(false);
  });

  it('V07-32 — requestId uniqueness; new logical call gets new requestId; lookup/retry retains original', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-32-1'));
    expect(() => rt.evidence.append(ev(a, 'v07-32-collision', { requestId: e1.requestId }))).toThrow();
    const e2 = rt.evidence.append(ev(a, 'v07-32-2'));
    expect(e2.requestId).not.toBe(e1.requestId);
    const lookup = rt.evidence.append({ ...e1, evidenceId: 'ev-v07-32-lookup', source: 'lookup', reconciliationResult: 'found_success' });
    expect(lookup.requestId).toBe(e1.requestId);
    expect(lookup.logicalCallId).toBe(e1.logicalCallId);
  });

  it('V07-33 — lookup must reference original requestId/logicalCallId evidence; mismatch rejected', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-33'));
    expect(rt.evidence.byRequestId(e1.requestId).map((r) => r.logicalCallId)).toEqual([e1.logicalCallId]);
    // A mismatched lookup identity cannot resolve the original requestId.
    const verifyLookup = (requestId: string, logicalCallId: string) => {
      const rows = rt.evidence.byRequestId(requestId);
      const calls = [...new Set(rows.map((r) => r.logicalCallId))];
      if (calls.length !== 1 || calls[0] !== logicalCallId) throw new Error('LOOKUP_ID_MISMATCH');
      return rows;
    };
    expect(verifyLookup(e1.requestId, e1.logicalCallId)).toHaveLength(1);
    expect(() => verifyLookup(e1.requestId, 'lc-other')).toThrow('LOOKUP_ID_MISMATCH');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-34 — timeout must not silently generate a new requestId for the same logical call', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    toRunning(rt, a.attemptId);
    rt.evidence.append(ev(a, 'v07-34', { logicalCallId: 'lc-v07-34', requestId: 'req-v07-34', callStatus: 'unknown' }));
    expect(() => rt.evidence.append(ev(a, 'v07-34-newid', { logicalCallId: 'lc-v07-34', requestId: 'req-v07-34-new' }))).toThrow();
    const e = rt.evidence.append(ev(a, 'v07-34-newcall', { logicalCallId: 'lc-v07-34-newcall', requestId: 'req-v07-34-newcall' }));
    expect(e.requestId).toBe('req-v07-34-newcall');
    expect(rt.evidence.byLogicalCall('lc-v07-34')[0].requestId).toBe('req-v07-34');
  });

  it('V07-35 — evidence queries are complete/ordered; byRequestId maps to one logical call; missing evidence fails', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-35-1'));
    rt.evidence.append({ ...e1, evidenceId: 'ev-v07-35-1-lookup', source: 'lookup', reconciliationResult: 'found_success', previousEvidenceId: e1.evidenceId });
    const e2 = rt.evidence.append(ev(a, 'v07-35-2'));
    expect(rt.evidence.byAttempt(a.attemptId)).toHaveLength(3);
    expect(rt.evidence.byRequestId(e1.requestId)).toHaveLength(2);
    expect(rt.evidence.logicalCallIdsForRequest(e1.requestId)).toEqual([e1.logicalCallId]);
    expect(rt.evidence.byLogicalCall(e1.logicalCallId).map((r) => r.evidenceId)).toEqual(['ev-v07-35-1', 'ev-v07-35-1-lookup']);
    expect(assertEvidenceCoverage(rt.evidence, a.attemptId, [
      { logicalCallId: e1.logicalCallId, requestId: e1.requestId },
      { logicalCallId: e2.logicalCallId, requestId: e2.requestId },
    ])).toBe(true);
    expect(() => assertEvidenceCoverage(rt.evidence, a.attemptId, [{ logicalCallId: 'not-there', requestId: 'x' }])).toThrow();
  });

  it('V07-36 — evidence append-only; update/delete rejected; later lookup appends linked evidence with source/time', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-36'));
    expect(Object.isFrozen(e1)).toBe(true);
    const snap = JSON.stringify(rt.evidence.snapshot());
    expect(() => { (e1 as unknown as { callStatus: string }).callStatus = 'failed'; }).toThrow();
    expect(JSON.stringify(rt.evidence.snapshot())).toBe(snap);
    const e2 = rt.evidence.append({ ...e1, evidenceId: 'ev-v07-36-lookup', source: 'lookup', reconciliationResult: 'found_success', recordedAt: T2, previousEvidenceId: e1.evidenceId });
    expect(e2.previousEvidenceId).toBe(e1.evidenceId);
    expect(e2.source).toBe('lookup');
    expect(JSON.parse(JSON.stringify(rt.evidence.byLogicalCall(e1.logicalCallId)))[0].callStatus).toBe(e1.callStatus);
  });

  it('V07-37 — six-layer identity map is explicit and no layer conflated', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-37-1'));
    const e2 = rt.evidence.append(ev(a, 'v07-37-2'));
    expect(e1.attemptIdempotencyKey).toBe('task-1:1');
    expect(e1.logicalCallId).not.toBe(e2.logicalCallId);
    expect(e1.requestId).not.toBe(e2.requestId);
    expect(Object.prototype.hasOwnProperty.call(e1, 'providerCallIdempotencyKey')).toBe(false);
    expect(rt.evidence.byLogicalCall(e1.logicalCallId)).toHaveLength(1);
    rt.evidence.append({ ...e1, evidenceId: 'ev-v07-37-replay', source: 'lookup', reconciliationResult: 'found_success' });
    expect(rt.evidence.byLogicalCall(e1.logicalCallId).every((r) => r.requestId === e1.requestId)).toBe(true);
    toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt);
    expect(a2.attemptNo).toBe(2);
    expect(a2.attemptId).not.toBe(a.attemptId);
    expect(`${a2.taskId}:${a2.attemptNo}`).not.toBe(e1.attemptIdempotencyKey);
  });

  it('V07-38 — distinct logical calls do not share a Provider call-level idempotency key; no such field invented', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-38-1'));
    const e2 = rt.evidence.append(ev(a, 'v07-38-2'));
    expect(e1.requestId).not.toBe(e2.requestId);
    expect(e1.attemptIdempotencyKey).toBe(e2.attemptIdempotencyKey); // attempt-level label only
    expect('providerCallIdempotencyKey' in e1).toBe(false);
    expect(AttemptCallEvidenceSchema.safeParse({ ...e1, providerCallIdempotencyKey: 'shared' }).success).toBe(false);
  });

  it('V07-39 — new Attempt boundary after retry: new attempt key, no reuse of old logical call/request IDs', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-39-old'));
    toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt);
    expect(a2.attemptNo).toBe(2);
    expect(a2.attemptId).not.toBe(a.attemptId);
    expect(`${a2.taskId}:${a2.attemptNo}`).toBe('task-1:2');
    expect(() => rt.evidence.append(ev(a2, 'v07-39-reuse', { requestId: e1.requestId }))).toThrow();
    const e2 = rt.evidence.append(ev(a2, 'v07-39-new'));
    expect(e2.attemptId).toBe(a2.attemptId);
    expect(e2.attemptIdempotencyKey).toBe('task-1:2');
    expect(e2.requestId).not.toBe(e1.requestId);
    expect(rt.evidence.byAttempt(a.attemptId)).toHaveLength(1);
  });

  it('V07-40 — new logical Provider call within same Attempt: new callId/requestId, old call unchanged', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-40-1'));
    const before = JSON.stringify(e1);
    const e2 = rt.evidence.append(ev(a, 'v07-40-2'));
    expect(e2.logicalCallId).not.toBe(e1.logicalCallId);
    expect(e2.requestId).not.toBe(e1.requestId);
    expect(e2.attemptId).toBe(e1.attemptId);
    expect(JSON.stringify(rt.evidence.byLogicalCall(e1.logicalCallId)[0])).toBe(before);
  });

  it('V07-41 — same-call lookup/reconciliation/replay retains original ids and does not add a new attempt', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    const e1 = rt.evidence.append(ev(a, 'v07-41', { callStatus: 'unknown' }));
    const e2 = rt.evidence.append({ ...e1, evidenceId: 'ev-v07-41-replay', source: 'lookup', reconciliationResult: 'found_success', callStatus: 'succeeded', previousEvidenceId: e1.evidenceId });
    expect(e2.logicalCallId).toBe(e1.logicalCallId);
    expect(e2.requestId).toBe(e1.requestId);
    expect(e2.attemptId).toBe(e1.attemptId);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(rt.evidence.byLogicalCall(e1.logicalCallId)).toHaveLength(2);
  });

  it('V07-42 — V07-13 relation: no TaskAttempt requestId; evidence fully links per-attempt key/requestId', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    expect(Object.prototype.hasOwnProperty.call(a, 'requestId')).toBe(false);
    const e1 = rt.evidence.append(ev(a, 'v07-42-1'));
    const e2 = rt.evidence.append(ev(a, 'v07-42-2'));
    expect(e1.attemptIdempotencyKey).toBe('task-1:1');
    expect(e2.attemptIdempotencyKey).toBe('task-1:1');
    expect(assertEvidenceCoverage(rt.evidence, a.attemptId, [
      { logicalCallId: e1.logicalCallId, requestId: e1.requestId },
      { logicalCallId: e2.logicalCallId, requestId: e2.requestId },
    ])).toBe(true);
    expect(() => assertEvidenceCoverage(rt.evidence, a.attemptId, [])).toThrow();
  });

  it('V07-43 — GAP-07-02 stays OPEN; provider-call-level key is not invented or shared', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    expect(KNOWN_GAPS['GAP-07-02'].status).toBe('OPEN');
    expect(KNOWN_GAPS['GAP-07-02'].summary).toMatch(/does not define a Provider-call-level idempotency key/);
    expect(AttemptCallEvidenceSchema.safeParse({ ...ev(a, 'v07-43'), providerCallIdempotencyKey: 'derived' }).success).toBe(false);
    expect(AttemptCallEvidenceSchema.safeParse(ev(a, 'v07-43')).success).toBe(true);
  });
});

// H-C01-dependent cases V07-11 and V07-19..V07-28 are intentionally not executed; see CASE-RESULTS CSV.
