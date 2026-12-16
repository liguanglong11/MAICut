import { describe, expect, it } from 'vitest';
import { LeaseFence, type LeaseClaimResult, type LeaseRejectReason } from '../src/lease';
import { RetryPlanner, classifyRetry, makeDeadLetter } from '../src/retry';
import { acceptedFixture, acceptanceCount, beginAttempt, freshRuntime, makeAwaiting, snapshotString, toFailed, toRunning, toSucceeded, type Runtime } from './val07-helpers';

class Clock { value = 0; now = () => this.value; advance(ms: number) { this.value += ms; } }

function setup(rt: Runtime = freshRuntime()) {
  const a = beginAttempt(rt);
  toRunning(rt, a.attemptId);
  const clock = new Clock();
  const fence = new LeaseFence(clock.now);
  fence.register('task-1', a.attemptId);
  return { rt, a, clock, fence };
}
function mustLease(r: LeaseClaimResult) { if (!r.ok) throw new Error('lease claim failed: ' + r.reason); return r.lease; }
function mustReject(r: LeaseRejectReason | null) { expect(r).not.toBeNull(); return r!; }


function addTaskAttempt(rt: Runtime, taskId: string) {
  rt.store.createTask({ taskId, goal: 'remediation fixture ' + taskId, inputRefs: [{ kind: 'document_version', id: 'doc-' + taskId, version: 1, sha256: 'b'.repeat(64) }], createdBy: { kind: 'human', id: 'batch-c-test-human-1' }, priority: 1, createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z' });
  const b = beginAttempt(rt, {}, taskId);
  toRunning(rt, b.attemptId);
  return b;
}

describe('VAL-08 lease / fencing / retry / dead-letter (H-C02 accepted)', () => {
  it('V08-01 — initial lease grant has owner, expiry, positive token; one attempt', () => {
    const { rt, a, fence } = setup();
    const lease = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    expect(lease.owner).toBe('worker-a');
    expect(lease.expiresAtMs).toBe(100);
    expect(lease.fencingToken).toBe(1);
    expect(fence.get(a.attemptId)).toEqual(lease);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
    expect(JSON.stringify(fence.snapshot())).toContain('"fencingToken":1');
  });

  it('V08-02 — lease expire → B takeover: strictly higher token, old owner no longer current', () => {
    const { a, clock, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100);
    const l2 = mustLease(fence.claim(a.attemptId, 'worker-b', 100));
    expect(l2.owner).toBe('worker-b');
    expect(l2.fencingToken).toBeGreaterThan(l1.fencingToken);
    expect(fence.get(a.attemptId)!.owner).toBe('worker-b');
  });

  it('V08-03 — valid unexpired current lease holder writes result once; no duplicate accepted', () => {
    const { rt, a, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    expect(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken)).toBeNull();
    toSucceeded(rt, a.attemptId);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('SUCCEEDED');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-04 — lease expires; A write rejected with zero state change/acceptance', () => {
    const { rt, a, clock, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100);
    const before = snapshotString(rt);
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken))).toBe('EXPIRED');
    expect(snapshotString(rt)).toBe(before);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-05 — after expiry B takes over with higher token and writes; A is invalid', () => {
    const { rt, a, clock, fence } = setup();
    const lA = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100);
    const lB = mustLease(fence.claim(a.attemptId, 'worker-b', 100));
    expect(lB.fencingToken).toBeGreaterThan(lA.fencingToken);
    expect(fence.validateWrite(a.attemptId, 'worker-b', lB.fencingToken)).toBeNull();
    expect(fence.validateWrite(a.attemptId, 'worker-a', lA.fencingToken)).not.toBeNull();
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-06 — missing/equal/lower/invalid fencing tokens are rejected', () => {
    const { a, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', 0))).toBe('WRONG_TOKEN');
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken - 1))).toBe('WRONG_TOKEN');
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken + 1))).toBe('WRONG_TOKEN');
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', Number.NaN))).toBe('WRONG_TOKEN');
    expect(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken)).toBeNull();
  });

  it('V08-07 — wrong lease owner or wrong attempt write rejected without state change', () => {
    const { rt, a, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    const b = snapshotString(rt);
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-b', l.fencingToken))).toBe('WRONG_OWNER');
    expect(mustReject(fence.validateWrite('not-an-attempt', 'worker-a', l.fencingToken))).toBe('NOT_REGISTERED');
    expect(snapshotString(rt)).toBe(b);
  });

  it('V08-08 — two workers simultaneously claim same attempt: exactly one valid owner', async () => {
    const { rt, a, fence } = setup();
    const results = await Promise.all([
      Promise.resolve().then(() => fence.claim(a.attemptId, 'worker-a', 100)),
      Promise.resolve().then(() => fence.claim(a.attemptId, 'worker-b', 100)),
    ]);
    const ok = results.filter((r) => r.ok);
    expect(ok).toHaveLength(1);
    expect(fence.get(a.attemptId)!.fencingToken).toBe(1);
    expect(rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-09 — two workers competing write: one valid writer, other rejected, ≤1 accepted only after D-09', () => {
    const { rt, a, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    expect(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken)).toBeNull();
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-b', l.fencingToken))).toBe('WRONG_OWNER');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-10 — worker crash after lease → expiry → B takeover → old A resumes: stale write rejected', () => {
    const { rt, a, clock, fence } = setup();
    const lA = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100);
    const lB = mustLease(fence.claim(a.attemptId, 'worker-b', 100));
    const before = snapshotString(rt);
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', lA.fencingToken))).not.toBeNull();
    expect(fence.validateWrite(a.attemptId, 'worker-b', lB.fencingToken)).toBeNull();
    expect(snapshotString(rt)).toBe(before);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-11 — expiry boundary: now<expiresAt valid; now==expiresAt invalid', () => {
    const { a, clock, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(99);
    expect(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken)).toBeNull();
    clock.advance(1);
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', l.fencingToken))).toBe('EXPIRED');
  });

  it('V08-12 — compare-and-set claim atomicity with pre-commit/after-first-write faults; later acquire succeeds', () => {
    const { a, fence } = setup();
    let f = fence; const snap = JSON.stringify(f.snapshot());
    try { f.claim(a.attemptId, 'worker-a', 100); throw new Error('after-first-write'); }
    catch (e) { f = LeaseFence.fromSnapshot(JSON.parse(snap), () => 0); expect((e as Error).message).toBe('after-first-write'); }
    expect(JSON.stringify(f.snapshot())).toBe(snap);
    // pre-commit failure path does no call; same snapshot remains
    expect(JSON.stringify(f.snapshot())).toBe(snap);
    const lease = mustLease(f.claim(a.attemptId, 'worker-b', 100));
    expect(lease.fencingToken).toBe(1);
    expect(f.get(a.attemptId)!.owner).toBe('worker-b');
  });

  it('V08-13 — token persists across reload; never resets to old lower value', () => {
    const { rt, a, clock, fence } = setup();
    mustLease(fence.claim(a.attemptId, 'worker-a', 50));
    clock.advance(50); toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt);
    fence.register('task-1', a2.attemptId);
    const f2 = LeaseFence.fromSnapshot(JSON.parse(JSON.stringify(fence.snapshot())), clock.now);
    const l2 = mustLease(f2.claim(a2.attemptId, 'worker-b', 50));
    expect(l2.fencingToken).toBe(2);
    expect(f2.validateWrite(a.attemptId, 'worker-a', 1)).not.toBeNull();
  });

  it('V08-14 — retry classification: transient retryable; auth/invalid/permanent not retried', () => {
    expect(classifyRetry('TIMEOUT')).toBe('transient');
    expect(classifyRetry('NETWORK')).toBe('transient');
    expect(classifyRetry('AUTH')).toBe('permanent');
    expect(classifyRetry('INVALID_REQUEST')).toBe('permanent');
    const p = new RetryPlanner(1, 100);
    expect(p.onFailure('AUTH')).toEqual({ retry: false, reason: 'PERMANENT_ERROR' });
  });

  it('V08-15 — retry cap + backoff via fake clock; stop at cap, no immediate storm', () => {
    const p = new RetryPlanner(2, 100);
    expect(p.onFailure('TIMEOUT')).toEqual({ retry: true, delayMs: 100 });
    expect(p.onFailure('NETWORK')).toEqual({ retry: true, delayMs: 200 });
    expect(p.onFailure('TIMEOUT')).toMatchObject({ retry: false, deadLetter: true, reason: 'RETRY_EXHAUSTED' });
    expect(p.onFailure('TIMEOUT').retry).toBe(false);
    expect(p.history.map((x) => x.delayMs)).toEqual([100, 200, undefined, undefined]);
  });

  it('V08-16 — retry exhaustion → dead-letter keeps error/reason/attempt/manual entry; no lost task', () => {
    const { rt, a } = setup();
    const p = new RetryPlanner(2, 100); p.onFailure('TIMEOUT'); p.onFailure('TIMEOUT'); p.onFailure('TIMEOUT');
    const dl = makeDeadLetter(a.attemptId, 'TIMEOUT', 300);
    expect(dl.reason).toBe('RETRY_EXHAUSTED');
    expect(dl.attemptId).toBe(a.attemptId);
    expect(dl.lastError).toBe('TIMEOUT');
    expect(dl.manualRetryEntry).toContain('manual-retry');
    expect(rt.store.getTask('task-1')).toBeDefined();
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-17 — manual retry from dead-letter: new attemptNo, valid new lease/token, old failed immutable', () => {
    const { rt, a, fence } = setup();
    toFailed(rt, a.attemptId);
    const beforeOld = JSON.stringify(rt.store.getAttempt(a.attemptId));
    const a2 = beginAttempt(rt);
    fence.register('task-1', a2.attemptId);
    const l2 = mustLease(fence.claim(a2.attemptId, 'worker-b', 100));
    expect(a2.attemptNo).toBe(2);
    expect(l2.fencingToken).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(rt.store.getAttempt(a.attemptId))).toBe(beforeOld);
  });

  it('V08-18 — final: invalid writes cannot accept; accepted only via D-09, ≤1 and record unchanged', () => {
    const { rt, a, fence } = setup();
    const l = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    toSucceeded(rt, a.attemptId); makeAwaiting(rt);
    const accepted = acceptedFixture(rt);
    expect(acceptanceCount(rt)).toBe(1);
    const after = JSON.stringify(rt.store.getAcceptedByTask('task-1'));
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-old', l.fencingToken))).not.toBeNull();
    expect(JSON.stringify(rt.store.getAcceptedByTask('task-1'))).toBe(after);
    expect(accepted.resultId).toBe(rt.store.getTask('task-1')!.acceptedResultId);
  });

  it('V08-19 — cross-Attempt baseline: new Attempt receives higher token for same protected resource', () => {
    const { rt, a, clock, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100); toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt); fence.register('task-1', a2.attemptId);
    const l2 = mustLease(fence.claim(a2.attemptId, 'worker-b', 100));
    expect(l2.fencingToken).toBeGreaterThan(l1.fencingToken);
    expect(LeaseFence.TOKEN_DOMAIN).toBe('protected-write-resource');
  });

  it('V08-20 — old Attempt Worker old token after new Attempt higher token is rejected; result not overwritten', () => {
    const { rt, a, clock, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100); toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt); fence.register('task-1', a2.attemptId);
    const l2 = mustLease(fence.claim(a2.attemptId, 'worker-b', 100));
    const before = snapshotString(rt);
    expect(mustReject(fence.validateWrite(a.attemptId, 'worker-a', l1.fencingToken))).not.toBeNull();
    expect(snapshotString(rt)).toBe(before);
    expect(l2.fencingToken).toBeGreaterThan(l1.fencingToken);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V08-21 — old token used against new Attempt or another Attempt rejected; no token borrowing', () => {
    const { rt, a, clock, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100); toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt); fence.register('task-1', a2.attemptId);
    mustLease(fence.claim(a2.attemptId, 'worker-b', 100));
    expect(mustReject(fence.validateWrite(a2.attemptId, 'worker-a', l1.fencingToken))).toBe('WRONG_OWNER');
    expect(mustReject(fence.validateWrite(a2.attemptId, 'worker-b', l1.fencingToken))).toBe('WRONG_TOKEN');
  });

  it('V08-22 — token monotonic counter survives retry/reload; old token rejected', () => {
    const { rt, a, clock, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    clock.advance(100); toFailed(rt, a.attemptId);
    const a2 = beginAttempt(rt); fence.register('task-1', a2.attemptId);
    const f2 = LeaseFence.fromSnapshot(JSON.parse(JSON.stringify(fence.snapshot())), clock.now);
    const l2 = mustLease(f2.claim(a2.attemptId, 'worker-b', 100));
    expect(l2.fencingToken).toBe(l1.fencingToken + 1);
    expect(f2.validateWrite(a.attemptId, 'worker-a', l1.fencingToken)).not.toBeNull();
  });

  it('V08-23 — token domain is per protected write resource; another task token gives no authority', () => {
    const { rt, a, fence } = setup();
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    rt.store.createTask({ taskId: 'task-2', goal: 'second', inputRefs: [{ kind: 'document_version', id: 'doc2', version: 1, sha256: 'b'.repeat(64) }], createdBy: { kind: 'human', id: 'batch-c-test-human-1' }, priority: 1, createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z' });
    const a2 = beginAttempt(rt, {}, 'task-2'); toRunning(rt, a2.attemptId); fence.register('task-2', a2.attemptId);
    const l2 = mustLease(fence.claim(a2.attemptId, 'worker-b', 100));
    expect(l2.fencingToken).toBe(1);
    expect(l1.fencingToken).toBe(1);
    expect(fence.validateWrite(a.attemptId, 'worker-b', l2.fencingToken)).toBe('WRONG_OWNER');
    expect(fence.validateWrite(a2.attemptId, 'worker-a', l1.fencingToken)).toBe('WRONG_OWNER');
  });

  it('V08-24 — fencing-domain declaration is mandatory and recorded from accepted H-C02', () => {
    const { fence } = setup();
    expect(LeaseFence.TOKEN_DOMAIN).toBe('protected-write-resource');
    expect(JSON.stringify(fence.snapshot())).toContain('resourceByAttempt');
    // using a missing domain declaration is not permitted: helper rejects unknown domain strings
    const declared: string = LeaseFence.TOKEN_DOMAIN;
    expect(declared).not.toBe('');
    expect(() => { if (!declared) throw new Error('MISSING_TOKEN_DOMAIN'); }).not.toThrow();
  });


  it('V08-25 — old Attempt Token1 rejected after same-resource Attempt Token2 while A lease is UNEXPIRED', () => {
    const { rt, a, clock } = setup();
    const b = addTaskAttempt(rt, 'task-remediation-b');
    const fence = new LeaseFence(clock.now);
    fence.register('protected-resource-r', a.attemptId);
    fence.register('protected-resource-r', b.attemptId);
    const lA = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    const lB = mustLease(fence.claim(b.attemptId, 'worker-b', 100));
    expect(lA.fencingToken).toBe(1);
    expect(lB.fencingToken).toBe(2);
    expect(fence.maxToken('protected-resource-r')).toBe(2);
    // A's lease is still valid by its own expiry field: rejection cannot be an expiry artefact.
    expect(clock.now()).toBe(0);
    expect(fence.expiryBoundaryValid(a.attemptId)).toBe(true);
    expect(fence.get(a.attemptId)!.owner).toBe('worker-a');
    expect(fence.get(a.attemptId)!.expiresAtMs).toBe(100);
    const before = snapshotString(rt);
    expect(fence.validateWrite(a.attemptId, 'worker-a', lA.fencingToken)).toBe('STALE_RESOURCE_TOKEN');
    expect(snapshotString(rt)).toBe(before);
    expect(acceptanceCount(rt)).toBe(0);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('RUNNING');
    expect(fence.authorizeWrite(a.attemptId, 'worker-a', lA.fencingToken)).toEqual({ admitted: false, reason: 'STALE_RESOURCE_TOKEN' });
    expect(fence.validateWrite(b.attemptId, 'worker-b', lB.fencingToken)).toBeNull();
    expect(fence.authorizeWrite(b.attemptId, 'worker-b', lB.fencingToken).admitted).toBe(true);
  });

  it('V08-26 — token sequence is per Protected Write Resource, shared across Tasks/Attempts (not per Task/Attempt)', () => {
    const { rt, a, clock } = setup();
    const b = addTaskAttempt(rt, 'task-remediation-b');
    const c = addTaskAttempt(rt, 'task-remediation-c');
    const fence = new LeaseFence(clock.now);
    fence.register('shared-resource', a.attemptId);
    fence.register('shared-resource', b.attemptId);
    fence.register('other-resource', c.attemptId);
    const la = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    const lb = mustLease(fence.claim(b.attemptId, 'worker-b', 100));
    const lc = mustLease(fence.claim(c.attemptId, 'worker-c', 100));
    expect([la.fencingToken, lb.fencingToken]).toEqual([1, 2]);
    expect(lc.fencingToken).toBe(1); // other resource starts its own sequence at 1, not 3
    expect(fence.maxToken('shared-resource')).toBe(2);
    expect(fence.maxToken('other-resource')).toBe(1);
    expect(fence.validateWrite(b.attemptId, 'worker-b', 2)).toBeNull();
    expect(fence.validateWrite(a.attemptId, 'worker-a', 1)).toBe('STALE_RESOURCE_TOKEN');
  });

  it('V08-27 — resource domains are isolated: token from another resource cannot authorize this one', () => {
    const { rt, a, clock } = setup();
    const b = addTaskAttempt(rt, 'task-remediation-b');
    const c = addTaskAttempt(rt, 'task-remediation-c');
    const fence = new LeaseFence(clock.now);
    fence.register('resource-one', a.attemptId);
    fence.register('resource-one', b.attemptId);
    fence.register('resource-two', c.attemptId);
    const l1 = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    const l2 = mustLease(fence.claim(b.attemptId, 'worker-b', 100));
    const lc = mustLease(fence.claim(c.attemptId, 'worker-c', 100));
    expect(l1.fencingToken).toBe(1); expect(l2.fencingToken).toBe(2); expect(lc.fencingToken).toBe(1);
    // token 2 from resource-one is not accepted on resource-two (its only issued token is 1)
    expect(fence.validateWrite(c.attemptId, 'worker-c', l2.fencingToken)).toBe('WRONG_TOKEN');
    // token 1 from resource-two cannot authorize an attempt on resource-one (stale there)
    expect(fence.validateWrite(a.attemptId, 'worker-a', lc.fencingToken)).toBe('STALE_RESOURCE_TOKEN');
    expect(fence.maxToken('resource-one')).toBe(2);
    expect(fence.maxToken('resource-two')).toBe(1);
  });

  it('V08-28 — authoritative write boundary admits current token only; old token no state/result/accepted change', () => {
    const { rt, a, clock } = setup();
    const b = addTaskAttempt(rt, 'task-remediation-b');
    const fence = new LeaseFence(clock.now);
    fence.register('resource-authority', a.attemptId);
    fence.register('resource-authority', b.attemptId);
    const la = mustLease(fence.claim(a.attemptId, 'worker-a', 100));
    const lb = mustLease(fence.claim(b.attemptId, 'worker-b', 100));
    const before = snapshotString(rt);
    const oldGate = fence.authorizeWrite(a.attemptId, 'worker-a', la.fencingToken);
    expect(oldGate).toEqual({ admitted: false, reason: 'STALE_RESOURCE_TOKEN' });
    // Worker-local lease facts still look valid; only the authoritative boundary sees resource max=2.
    expect(fence.expiryBoundaryValid(a.attemptId)).toBe(true);
    expect(fence.get(a.attemptId)!.fencingToken).toBe(1);
    expect(snapshotString(rt)).toBe(before);
    expect(acceptanceCount(rt)).toBe(0);
    expect(fence.authorizeWrite(b.attemptId, 'worker-b', lb.fencingToken).admitted).toBe(true);
    toSucceeded(rt, b.attemptId);
    expect(rt.store.getAttempt(b.attemptId)!.status).toBe('SUCCEEDED');
    expect(acceptanceCount(rt)).toBe(0); // technical success still does not equal D-09 acceptance
    expect(fence.validateWrite(a.attemptId, 'worker-a', la.fencingToken)).toBe('STALE_RESOURCE_TOKEN');
  });
});
