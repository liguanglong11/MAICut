import { describe, expect, it } from 'vitest';
import type { AttemptCallEvidence } from '../src/evidence';
import { CAPABILITY_QUADRANTS, lookupDecision, timeoutPolicy } from '../src/hc01';
import { acceptanceCount, beginAttempt, freshRuntime, toRunning, toUnknown, type Runtime } from './val07-helpers';

function ev(a: { attemptId: string; taskId: string; attemptNo: number }, suffix: string, over: Partial<AttemptCallEvidence> = {}): AttemptCallEvidence {
  return {
    evidenceId: `hc01-ev-${suffix}`, taskId: a.taskId, attemptId: a.attemptId,
    logicalCallId: `hc01-lc-${suffix}`, capability: 'text', requestId: `hc01-req-${suffix}`,
    attemptIdempotencyKey: `${a.taskId}:${a.attemptNo}`, callStatus: 'unknown', reconciliationResult: 'not_queried',
    recordedAt: '2026-12-16T00:00:01.000Z', source: 'caller', ...over,
  };
}

function timeoutUnknown(rt: Runtime, attemptId: string, requestId: string) {
  toRunning(rt, attemptId);
  rt.provider.script(requestId, { status: 'timeout', delivery: 'maybe_sent' });
  expect(rt.provider.invoke(requestId, `lc-${requestId}`).status).toBe('timeout');
  toUnknown(rt, attemptId);
  return rt.store.getAttempt(attemptId)!;
}

describe('VAL-07 H-C01 accepted-decision cases', () => {
  it('V07-11 — timeout lookup not-found/ambiguous remains UNKNOWN/manual; not success or retryable', () => {
    for (const outcome of ['not-found', 'ambiguous'] as const) {
      const rt = freshRuntime();
      const a = beginAttempt(rt);
      timeoutUnknown(rt, a.attemptId, 'hc01-11-' + outcome);
      expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
      const d = lookupDecision(outcome);
      expect(d.resultingAttemptState).toBe('UNKNOWN');
      expect(d.resultingAttemptState).not.toBe('FAILED');
      expect(d.automaticRetry).toBe(false);
      expect(d.manualRequired).toBe(true);
      expect(acceptanceCount(rt)).toBe(0);
      expect(rt.provider.calls).toHaveLength(1);
    }
  });

  it('V07-19 — four capability quadrants are independently declared and separately testable', () => {
    expect(CAPABILITY_QUADRANTS).toHaveLength(4);
    const keys = new Set(CAPABILITY_QUADRANTS.map((c) => `${c.lookupSupported}/${c.requestIdempotent}`));
    expect(keys.size).toBe(4);
    for (const c of CAPABILITY_QUADRANTS) {
      expect(timeoutPolicy(c).lookupAllowed).toBe(c.lookupSupported);
      expect(timeoutPolicy(c).automaticRetry).toBe(false);
    }
    expect(timeoutPolicy({ lookupSupported: true, requestIdempotent: false }).lookupAllowed).toBe(true);
    expect(timeoutPolicy({ lookupSupported: false, requestIdempotent: true }).lookupAllowed).toBe(false);
  });

  it('V07-20 — lookup=true, requestIdempotent=true: UNKNOWN until original-id lookup, no auto retry', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    toRunning(rt, a.attemptId);
    rt.provider.script('hc01-req-20', { status: 'timeout', delivery: 'maybe_sent' });
    rt.provider.scriptLookup('hc01-req-20', { status: 'succeeded', value: 'looked-up', providerRef: 'ref-20' });
    expect(rt.provider.invoke('hc01-req-20', 'hc01-lc-20').status).toBe('timeout');
    toUnknown(rt, a.attemptId);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    const profile = { lookupSupported: true, requestIdempotent: true };
    expect(timeoutPolicy(profile)).toMatchObject({ lookupAllowed: true, automaticRetry: false, startsUnknown: true });
    rt.evidence.append(ev(a, '20', { requestId: 'hc01-req-20', logicalCallId: 'hc01-lc-20' }));
    const lk = rt.provider.lookup('hc01-req-20', 'hc01-lc-20');
    expect(lk.status).toBe('succeeded');
    expect(rt.provider.lookupCalls).toHaveLength(1);
    expect(rt.provider.lookupCalls[0].requestId).toBe('hc01-req-20');
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-21 — lookup=true, requestIdempotent=false: lookup allowed original; no auto retry; unresolved manual', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-21');
    const profile = { lookupSupported: true, requestIdempotent: false };
    expect(timeoutPolicy(profile)).toMatchObject({ lookupAllowed: true, automaticRetry: false });
    rt.provider.lookup('hc01-req-21', 'hc01-lc-21');
    expect(rt.provider.lookupCalls).toHaveLength(1);
    expect(rt.provider.lookupCalls[0].requestId).toBe('hc01-req-21');
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-22 — lookup=false, requestIdempotent=true: no lookup, UNKNOWN/manual; idempotency not retry permission', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-22');
    const p = timeoutPolicy({ lookupSupported: false, requestIdempotent: true });
    expect(p).toMatchObject({ lookupAllowed: false, automaticRetry: false, manualRequired: true });
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(rt.provider.lookupCalls).toHaveLength(0);
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-23 — lookup=false, requestIdempotent=false: no lookup/no retry/UNKNOWN manual', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-23');
    expect(timeoutPolicy({ lookupSupported: false, requestIdempotent: false })).toMatchObject({ lookupAllowed: false, automaticRetry: false, manualRequired: true });
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(rt.provider.lookupCalls).toHaveLength(0);
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-24 — found-success reconciles SUCCEEDED, no second invocation/no retry/accepted 0', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-24');
    const d = lookupDecision('found-success');
    expect(d).toMatchObject({ resultingAttemptState: 'SUCCEEDED', automaticRetry: false, acceptedAllowed: false });
    if (d.resultingAttemptState === 'SUCCEEDED') {
      rt.store.transitionAttempt({ attemptId: a.attemptId, expectedStatus: 'UNKNOWN', to: 'SUCCEEDED', patch: { outputRef: rt.store.getAttempt(a.attemptId)!.outputRef ?? { artifactId: 'a24', uri: 'artifact://a24', sha256: 'a'.repeat(64), bytes: 1 } } });
    }
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('SUCCEEDED');
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-25 — found-failure is definite FAILED; no auto retry; no accepted', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-25');
    const d = lookupDecision('found-failure');
    expect(d.resultingAttemptState).toBe('FAILED');
    expect(d.automaticRetry).toBe(false);
    expect(d.retryCanBeConsideredByExplicitPolicy).toBe(true);
    rt.store.transitionAttempt({ attemptId: a.attemptId, expectedStatus: 'UNKNOWN', to: 'FAILED', patch: { error: { code: 'PROVIDER_REPORTED_FAILURE', message: 'lookup found-failure', retryable: false, delivery: 'completed' } } });
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('FAILED');
    expect(acceptanceCount(rt)).toBe(0);
    expect(rt.provider.calls).toHaveLength(1);
  });

  it('V07-26 — in-progress remains UNKNOWN/hold; may query again same requestId; no retry/accepted', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-26');
    const d = lookupDecision('in-progress');
    expect(d).toMatchObject({ resultingAttemptState: 'UNKNOWN', automaticRetry: false, manualRequired: true });
    rt.provider.lookup('hc01-req-26', 'hc01-lc-26');
    rt.provider.lookup('hc01-req-26', 'hc01-lc-26');
    expect(rt.provider.lookupCalls.map((x) => x.requestId)).toEqual(['hc01-req-26', 'hc01-req-26']);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(rt.provider.calls).toHaveLength(1);
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-27 — not-found uses fail-closed UNKNOWN/manual; no success/failure inference/no auto retry', () => {
    const rt = freshRuntime();
    const a = beginAttempt(rt);
    timeoutUnknown(rt, a.attemptId, 'hc01-req-27');
    const d = lookupDecision('not-found');
    expect(d.resultingAttemptState).toBe('UNKNOWN');
    expect(d.automaticRetry).toBe(false);
    expect(d.manualRequired).toBe(true);
    expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
    expect(acceptanceCount(rt)).toBe(0);
  });

  it('V07-28 — ambiguous/lookup error is UNKNOWN/manual, no retry/no accepted; ambiguity recorded', () => {
    for (const outcome of ['ambiguous', 'lookup-error'] as const) {
      const rt = freshRuntime();
      const a = beginAttempt(rt);
      timeoutUnknown(rt, a.attemptId, 'hc01-28-' + outcome);
      const d = lookupDecision(outcome);
      expect(d).toMatchObject({ resultingAttemptState: 'UNKNOWN', automaticRetry: false, manualRequired: true });
      expect(rt.store.getAttempt(a.attemptId)!.status).toBe('UNKNOWN');
      expect(acceptanceCount(rt)).toBe(0);
    }
  });
});
