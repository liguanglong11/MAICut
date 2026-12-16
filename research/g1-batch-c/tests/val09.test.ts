import { describe, expect, it } from 'vitest';
import { CandidateRejectionSchema } from '../src/batch-b-model';
import { AcceptanceService, AuthorityRegistry, UNAUTHENTICATED, authAs, decisionKey, qcHashFor, requestFingerprint, type AcceptanceDecision, type AcceptanceRequest, type AuthContext } from '../src/acceptance';
import { KNOWN_GAPS } from '../src/gaps-decision-resumed';
import { acceptanceCount, beginAttempt, freshRuntime, makeAwaiting, toFailed, toRunning, type Runtime } from './val07-helpers';

const ACCEPT_HUMAN = { kind: 'human' as const, id: 'batch-c-test-accept-human' };
const REJECT_HUMAN = { kind: 'human' as const, id: 'batch-c-test-reject-human' };
const OTHER_HUMAN = { kind: 'human' as const, id: 'batch-c-test-other-human' };
const GRANTOR = { kind: 'human' as const, id: 'batch-c-test-grantor' };
const QC_REF = 'qc-ref-batch-c-1';
const QC_HASH = qcHashFor(QC_REF);
const T0 = '2026-12-16T00:00:00.000Z';
const T1 = '2026-12-16T00:00:01.000Z';
const T2 = '2026-12-16T00:00:02.000Z';

type Ctx = { rt: Runtime; svc: AcceptanceService; reg: AuthorityRegistry; req: AcceptanceRequest };
function setup(options: { accept?: boolean; reject?: boolean } = { accept: true, reject: true }): Ctx {
  const rt = freshRuntime();
  beginAttempt(rt);
  const { attempt } = makeAwaiting(rt);
  const reg = new AuthorityRegistry();
  if (options.accept !== false) reg.grant('ACCEPT', ACCEPT_HUMAN, GRANTOR, T0, 'batch-c-human-decision');
  if (options.reject !== false) reg.grant('REJECT', REJECT_HUMAN, GRANTOR, T0, 'batch-c-human-decision');
  const svc = new AcceptanceService(rt.store, reg, () => T2);
  svc.setQc(attempt.attemptId, { status: 'PASS', ref: QC_REF, hash: QC_HASH });
  const req: AcceptanceRequest = {
    taskId: 'task-1', attemptId: attempt.attemptId, decision: 'ACCEPT', decidedBy: ACCEPT_HUMAN, decidedAt: T1,
    reason: 'human accepted after QC', qcRef: QC_REF, qcHash: QC_HASH, outputRef: attempt.outputRef!, outputHash: attempt.outputRef!.sha256,
  };
  return { rt, svc, reg, req };
}
function rejectReq(ctx: Ctx): AcceptanceRequest { return { ...ctx.req, decision: 'REJECT', decidedBy: REJECT_HUMAN, decidedAt: T1, reason: 'human rejected' }; }

describe('VAL-09 acceptance: authentication, ownership, idempotency, authorization, guards (53 cases)', () => {
  it('V09-01 — QC PASS alone without human acceptance leaves accepted 0', () => {
    const c = setup();
    expect(c.svc.decisions).toHaveLength(0);
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(c.rt.store.getTask('task-1')!.status).toBe('AWAITING_ACCEPTANCE');
  });

  it('V09-02 — QC FAIL cannot accept; accepted 0', () => {
    const c = setup();
    c.svc.setQc(c.req.attemptId, { status: 'FAIL', ref: QC_REF, hash: QC_HASH });
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(out.kind).toBe('INVALID');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-03 — queue done/worker success alone never accepted', () => {
    const c = setup();
    const d = c.rt.store.reconcile('task-1');
    expect(d.kind).toBe('AWAITING_ACCEPTANCE');
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(c.svc.decisions).toHaveLength(0);
  });

  it('V09-04 — authorized explicit named acceptance yields exactly one full AcceptedTaskResult', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(out.kind).toBe('ACCEPTED');
    expect(acceptanceCount(c.rt)).toBe(1);
    const ar = c.rt.store.getAcceptedByTask('task-1')!;
    expect(ar.taskId).toBe('task-1');
    expect(ar.attemptId).toBe(c.req.attemptId);
    expect(ar.acceptedBy).toEqual(ACCEPT_HUMAN);
    expect(ar.acceptedAt).toBe(T1);
    expect(ar.hash).toBe(c.req.outputHash);
    expect(ar.qc.status).toBe('PASS');
    expect(c.rt.store.getTask('task-1')!.status).toBe('ACCEPTED');
    expect(c.rt.store.getTask('task-1')!.acceptedResultId).toBe(ar.resultId);
  });

  it('V09-05 — untrusted/unlisted Human incl presumed owner/admin/operator denied; accepted 0', () => {
    const c = setup();
    const human = { ...OTHER_HUMAN, id: 'admin' };
    const out = c.svc.decide(authAs(human), { ...c.req, decidedBy: human });
    expect(out.kind).toBe('AUTHORIZATION_DENIED');
    const role = c.svc.decide(authAs({ kind: 'role', id: 'admin' }), { ...c.req, decidedBy: { kind: 'role', id: 'admin' } });
    expect(role.kind).toBe('AUTH_REJECTED');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-06 — missing/ambiguous actor or missing reason is rejected; no accepted', () => {
    const c = setup();
    const missingReason = c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, reason: '' });
    expect(missingReason.kind).toBe('INVALID');
    const missingActor = c.svc.decide(UNAUTHENTICATED, { ...c.req, decidedBy: undefined as never });
    expect(missingActor.kind).toBe('AUTH_REJECTED');
    const ambiguous = c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: ACCEPT_HUMAN });
    expect(ambiguous.kind).toBe('AUTH_REJECTED');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-07 — authorized Human rejection creates CandidateRejection and no accepted', () => {
    const c = setup();
    const out = c.svc.decide(authAs(REJECT_HUMAN), rejectReq(c));
    expect(out.kind).toBe('REJECTED');
    expect(acceptanceCount(c.rt)).toBe(0);
    const t = c.rt.store.getTask('task-1')!;
    expect(t.status).toBe('OPEN');
    expect(t.candidateRejections).toHaveLength(1);
    expect(t.candidateRejections[0].attemptId).toBe(c.req.attemptId);
    expect(t.candidateRejections[0].rejectedBy).toEqual(REJECT_HUMAN);
    expect(t.candidateRejections[0].reason).toBe('human rejected');
  });

  it('V09-08 — after rejection, accepting old candidate is conflict; no accepted, only explicit retry can follow', () => {
    const c = setup();
    expect(c.svc.decide(authAs(REJECT_HUMAN), rejectReq(c)).kind).toBe('REJECTED');
    const after = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(after.kind).not.toBe('ACCEPTED'); // ownership gate: REJECT_HUMAN owns the key, ACCEPT_HUMAN is another identity
    expect(after.kind).toBe('ACCESS_DENIED');
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(c.rt.store.listAttempts('task-1')).toHaveLength(1);
    expect(c.rt.store.getTask('task-1')!.candidateRejections).toHaveLength(1);
  });

  it('V09-09 — duplicate acceptance is idempotent: one accepted, original returned', () => {
    const c = setup();
    const first = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    const second = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(first.kind).toBe('ACCEPTED'); expect(second.kind).toBe('REPLAY');
    expect(acceptanceCount(c.rt)).toBe(1);
    expect(c.svc.decisions).toHaveLength(1);
    if (second.kind === 'REPLAY') expect(second.decision.decisionId).toBe((first as any).decision.decisionId);
  });

  it('V09-10 — controlled simultaneous acceptance: one accepted maximum, no overwrite', async () => {
    const c = setup();
    const outs = await Promise.all([Promise.resolve().then(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req)), Promise.resolve().then(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req))]);
    expect(outs.filter((o) => o.kind === 'ACCEPTED')).toHaveLength(1);
    expect(acceptanceCount(c.rt)).toBe(1);
    expect(c.svc.decisions).toHaveLength(1);
  });

  it('V09-11 — accepting wrong task/attempt, non-current, non-SUCCEEDED or wrong status rejected', () => {
    const c = setup();
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, attemptId: 'missing-attempt' }).kind).toBe('INVALID');
    // make a pending non-current attempt shape: recreate a task in OPEN state with pending attempt
    const c2 = freshRuntime(); beginAttempt(c2); const q = setupCtx(c2);
    expect(q.svc.decide(authAs(ACCEPT_HUMAN), q.req).kind).toBe('INVALID');
    expect(acceptanceCount(c.rt) + acceptanceCount(c2)).toBe(0);
  });

  it('V09-12 — Accepted hash != outputRef sha256; missing/invalid output/hash/qc rejected', () => {
    const c = setup();
    const h = c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, outputHash: 'b'.repeat(64) });
    expect(h.kind).toBe('INVALID');
    const q = c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, qcRef: '' });
    expect(q.kind).toBe('INVALID');
    const qm = c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, qcHash: 'bad' });
    expect(qm.kind).toBe('INVALID');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-13 — audit completeness: who/when/why/links all present after accept', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(out.kind).toBe('ACCEPTED'); if (out.kind !== 'ACCEPTED') return;
    const d = out.decision;
    expect(d.decidedBy).toEqual(ACCEPT_HUMAN);
    expect(d.decidedAt).toBe(T1);
    expect(d.reason).toBe(c.req.reason);
    expect(d.taskId).toBe('task-1');
    expect(d.attemptId).toBe(c.req.attemptId);
    expect(d.acceptedResultId).toBe(out.acceptedResult.resultId);
    expect(d.qcRef).toBe(QC_REF); expect(d.qcHash).toBe(QC_HASH);
    expect(d.outputHash).toBe(out.acceptedResult.hash);
    expect(d.recordedAt).toBe(T2);
  });

  it('V09-14 — atomic accepted record + Task ACCEPTED with pre-commit/after-first-write faults; later accept once', () => {
    const c = setup();
    const before = JSON.stringify(c.svc.store.snapshot());
    c.svc.store.hooks.beforeCommit = () => { throw new Error('FAULT_PRECOMMIT'); };
    expect(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req)).toThrow('FAULT_PRECOMMIT');
    c.svc.store.hooks.beforeCommit = undefined; c.rt.store = c.svc.store;
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(JSON.stringify(c.svc.store.snapshot())).toBe(before);
    c.svc.store.hooks.afterFirstCommitWrite = () => { throw new Error('FAULT_AFTER_FIRST_WRITE'); };
    expect(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req)).toThrow('FAULT_AFTER_FIRST_WRITE');
    c.svc.store.hooks.afterFirstCommitWrite = undefined; c.rt.store = c.svc.store;
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(JSON.stringify(c.svc.store.snapshot())).toBe(before);
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(out.kind).toBe('ACCEPTED'); expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-15 — AcceptedTaskResult is immutable in place (H-B02 boundary); no business revocation test', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(out.kind).toBe('ACCEPTED'); if (out.kind !== 'ACCEPTED') throw new Error('setup');
    expect(Object.prototype.hasOwnProperty.call(c.svc.store, 'updateAcceptedResult')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(c.svc.store, 'deleteAcceptedResult')).toBe(false);
    const before = JSON.stringify(c.svc.store.snapshot().accepted);
    try { (out as any).acceptedResult.hash = '0'.repeat(64); } catch { /* clone */ }
    expect(JSON.stringify(c.svc.store.snapshot().accepted)).toBe(before);
    c.rt.store = c.svc.store;
    expect(() => c.svc.store.appendAcceptedResult({ ...out.acceptedResult, hash: 'b'.repeat(64) })).toThrow();
    expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-16 — invalid paths do not create accepted; valid path yields at most one', () => {
    const c = setup();
    expect(c.svc.decide(UNAUTHENTICATED, c.req).kind).toBe('AUTH_REJECTED');
    expect(c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: OTHER_HUMAN }).kind).toBe('AUTHORIZATION_DENIED');
    expect(acceptanceCount(c.rt)).toBe(0);
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(acceptanceCount(c.rt)).toBe(1);
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('REPLAY');
    expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-17 — authorized ACCEPT creates one AcceptanceDecision linked 1:1 to AcceptedTaskResult', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(out.kind).toBe('ACCEPTED'); if (out.kind !== 'ACCEPTED') return;
    expect(out.decision.decisionKey).toBe(decisionKey(c.req.taskId, c.req.attemptId));
    expect(out.decision.requestFingerprint).toBe(requestFingerprint(c.req));
    expect(out.decision.decision).toBe('ACCEPT');
    expect(out.decision.acceptedResultId).toBe(out.acceptedResult.resultId);
    expect(out.decision.candidateRejectionId).toBeUndefined();
    expect(out.acceptedResult.acceptedBy).toEqual(out.decision.decidedBy);
    expect(out.acceptedResult.acceptedAt).toBe(out.decision.decidedAt);
  });

  it('V09-18 — authorized REJECT uses AcceptanceDecision referencing one existing CandidateRejection', () => {
    const c = setup();
    const out = c.svc.decide(authAs(REJECT_HUMAN), rejectReq(c)); expect(out.kind).toBe('REJECTED'); if (out.kind !== 'REJECTED') return;
    expect(out.decision.candidateRejectionId).toBe(out.rejection.rejectionId);
    expect(out.decision.acceptedResultId).toBeUndefined();
    expect(c.rt.store.getTask('task-1')!.candidateRejections).toHaveLength(1);
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-19 — CandidateRejection.reason is optional schema but AcceptanceDecision.reason is required', () => {
    const parsed = CandidateRejectionSchema.safeParse({ rejectionId: 'r1', attemptId: 'a1', rejectedAt: T0, rejectedBy: REJECT_HUMAN });
    expect(parsed.success).toBe(true);
    const c = setup();
    expect(c.svc.decide(authAs(REJECT_HUMAN), { ...rejectReq(c), reason: '' }).kind).toBe('INVALID');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-20 — AcceptanceDecision uniqueness/idempotency/conflict', () => {
    const c = setup();
    const a = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(a.kind).toBe('ACCEPTED');
    const same = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(same.kind).toBe('REPLAY');
    const diff = c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, reason: 'changed reason' }); expect(diff.kind).toBe('IDEMPOTENCY_CONFLICT');
    expect(c.svc.decisions).toHaveLength(1); expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-21 — AcceptanceDecision append-only/immutable', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(out.kind).toBe('ACCEPTED'); if (out.kind !== 'ACCEPTED') return;
    expect(Object.isFrozen(out.decision)).toBe(true);
    const snap = JSON.stringify(c.svc.decisions);
    expect(() => { (out.decision as any).reason = 'mutated'; }).toThrow();
    expect(JSON.stringify(c.svc.decisions)).toBe(snap);
  });

  it('V09-22 — QC ref/hash missing or mismatched -> rejected, accepted 0', () => {
    const c = setup();
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, qcRef: 'wrong-ref' }).kind).toBe('INVALID');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, qcHash: '0'.repeat(64) }).kind).toBe('INVALID');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-23 — ACCEPT/REJECT reference exclusivity and no dual truth', () => {
    const a = setup(); const outA = a.svc.decide(authAs(ACCEPT_HUMAN), a.req); expect(outA.kind).toBe('ACCEPTED');
    if (outA.kind === 'ACCEPTED') { expect(outA.decision.acceptedResultId).toBeTruthy(); expect(outA.decision.candidateRejectionId).toBeUndefined(); }
    const b = setup(); const outB = b.svc.decide(authAs(REJECT_HUMAN), rejectReq(b)); expect(outB.kind).toBe('REJECTED');
    if (outB.kind === 'REJECTED') { expect(outB.decision.candidateRejectionId).toBeTruthy(); expect(outB.decision.acceptedResultId).toBeUndefined(); }
  });

  it('V09-24 — missing/inconsistent audit links (task/attempt/actor) rejected', () => {
    const c = setup();
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, taskId: 'missing-task' }).kind).toBe('INVALID');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, attemptId: 'missing-attempt' }).kind).toBe('INVALID');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, decidedBy: ACCEPT_HUMAN, reason: '' }).kind).toBe('INVALID');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-25 — ACCEPT allowlist does not grant REJECT', () => {
    const c = setup({ accept: true, reject: false });
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...rejectReq(c), decidedBy: ACCEPT_HUMAN }).kind).toBe('AUTHORIZATION_DENIED');
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-26 — REJECT allowlist only → ACCEPT attempt denied', () => {
    const c = setup({ accept: false, reject: true });
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('AUTHORIZATION_DENIED');
    expect(c.svc.decide(authAs(REJECT_HUMAN), rejectReq(c)).kind).toBe('REJECTED');
  });

  it('V09-27 — ACCEPT/REJECT are separate allowlists, same actor only if explicitly granted both', () => {
    const c = setup({ accept: true, reject: true });
    expect(c.reg.isAllowed('ACCEPT', ACCEPT_HUMAN)).toBe(true);
    expect(c.reg.isAllowed('REJECT', ACCEPT_HUMAN)).toBe(false);
    c.reg.grant('REJECT', ACCEPT_HUMAN, GRANTOR, T1, 'explicit second grant');
    expect(c.reg.isAllowed('REJECT', ACCEPT_HUMAN)).toBe(true);
  });

  it('V09-28 — grant/revocation records: explicit by Human, revocation effective for later, earlier records unchanged', () => {
    const c = setup({ accept: true, reject: false });
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(out.kind).toBe('ACCEPTED');
    const before = JSON.stringify(c.svc.decisions);
    c.reg.revoke('ACCEPT', ACCEPT_HUMAN, GRANTOR, T2, 'human revoke');
    expect(c.reg.isAllowed('ACCEPT', ACCEPT_HUMAN)).toBe(false);
    expect(c.reg.grants).toHaveLength(1);
    expect(c.reg.revocations).toHaveLength(1);
    expect(c.reg.revocations[0].revokedBy).toEqual(GRANTOR);
    expect(JSON.stringify(c.svc.decisions)).toBe(before);
    // after revocation, a later new decision action on another task must be denied (GAP-09-04 replay-after-revocation is not judged here)
    const rt2 = freshRuntime(); beginAttempt(rt2); const aw = makeAwaiting(rt2); const svc2 = new AcceptanceService(rt2.store, c.reg, () => T2);
    svc2.setQc(aw.attempt.attemptId, { status: 'PASS', ref: QC_REF, hash: QC_HASH });
    const r2 = svc2.decide(authAs(ACCEPT_HUMAN), { ...c.req, taskId: 'task-1', attemptId: aw.attempt.attemptId, decidedAt: T1 });
    expect(r2.kind).toBe('AUTHORIZATION_DENIED');
  });

  it('V09-29 — no implicit owner/admin/operator/developer/agent/shared-token permission', () => {
    const c = setup({ accept: false, reject: false });
    for (const actor of [{ kind: 'human' as const, id: 'owner' }, { kind: 'human' as const, id: 'admin' }, { kind: 'human' as const, id: 'operator' }, { kind: 'human' as const, id: 'developer' }, { kind: 'role' as const, id: 'agent' }, { kind: 'system' as const, id: 'shared-token' }]) {
      expect(c.reg.isAllowed('ACCEPT', actor)).toBe(false);
      expect(c.svc.decide(authAs(actor), { ...c.req, decidedBy: actor }).kind).not.toBe('ACCEPTED');
    }
    expect(acceptanceCount(c.rt)).toBe(0);
  });

  it('V09-30 — authenticated original principal same decisionKey same fingerprint replay', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const r = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(r.kind).toBe('REPLAY');
    expect(c.svc.trace).toContain('ownership:pass'); expect(c.svc.trace).toContain('idempotency:replay');
  });

  it('V09-31 — authenticated original owner same key different fingerprint → IDEMPOTENCY_CONFLICT', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, reason: 'changed' }).kind).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('V09-32 — replay after Task/Attempt state, revision or QC change returns original without mutable guards', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    c.svc.setQc(c.req.attemptId, { status: 'FAIL', ref: 'changed', hash: '0'.repeat(64) });
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('REPLAY');
  });

  it('V09-33 — ACCEPT vs REJECT share one decisionKey namespace: opposite outcome conflicts', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, decision: 'REJECT' }).kind).toBe('IDEMPOTENCY_CONFLICT');
    expect(c.svc.decisions).toHaveLength(1); expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-34 — requestFingerprint covers exactly the declared fields and canonicalizes stably', () => {
    const c = setup(); const base = requestFingerprint(c.req); expect(base).toMatch(/^[0-9a-f]{64}$/); expect(requestFingerprint(c.req)).toBe(base);
    const variants: AcceptanceRequest[] = [
      { ...c.req, taskId: 'task-x' }, { ...c.req, attemptId: 'attempt-x' }, { ...c.req, decision: 'REJECT' },
      { ...c.req, decidedBy: { ...ACCEPT_HUMAN, id: 'other' } }, { ...c.req, decidedAt: T2 }, { ...c.req, reason: 'another' },
      { ...c.req, qcRef: 'other-qc' }, { ...c.req, qcHash: '0'.repeat(64) }, { ...c.req, outputHash: '0'.repeat(64) },
    ];
    for (const v of variants) expect(requestFingerprint(v)).not.toBe(base);
    expect(requestFingerprint({ ...c.req, decidedBy: { id: ACCEPT_HUMAN.id, kind: 'human' } })).toBe(base);
  });

  it('V09-35 — controlled simultaneous same-key idempotent requests: one accepted, one replay', async () => {
    const c = setup();
    const outs = await Promise.all([Promise.resolve().then(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req)), Promise.resolve().then(() => c.svc.decide(authAs(ACCEPT_HUMAN), c.req))]);
    expect(outs.map((x) => x.kind).sort()).toEqual(['ACCEPTED', 'REPLAY']);
    expect(acceptanceCount(c.rt)).toBe(1); expect(c.svc.decisions).toHaveLength(1);
  });

  it('V09-36 — missing/ambiguous key/fingerprint cannot claim idempotency PASS; GAP-09-02 remains OPEN', () => {
    expect(KNOWN_GAPS['GAP-09-02'].status).toBe('OPEN');
    const c = setup();
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, reason: '' }).kind).toBe('INVALID');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, attemptId: '' }).kind).toBe('INVALID');
    expect(c.svc.decisions).toHaveLength(0);
  });

  it('V09-37 — unauthenticated caller with existing decisionKey + exact fingerprint rejected without content/ref', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const r = c.svc.decide(UNAUTHENTICATED, c.req); expect(r.kind).toBe('AUTH_REJECTED');
    const s = JSON.stringify(r); expect(s).not.toContain('acceptedResultId'); expect(s).not.toContain('candidateRejectionId');
    expect(c.svc.trace).not.toContain('lookup:start');
  });

  it('V09-38 — authenticated principal != decidedBy (forged) rejected before lookup', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const r = c.svc.decide(authAs(OTHER_HUMAN), c.req); expect(r.kind).toBe('AUTH_REJECTED');
    expect(c.svc.trace).not.toContain('lookup:start');
  });

  it('V09-39 — original authenticated principal exact request replay succeeds', () => {
    const c = setup(); const first = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(first.kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('REPLAY');
  });

  it('V09-40 — after Task/revision/QC change original principal still gets original; no guard rerun', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    c.svc.setQc(c.req.attemptId, { status: 'FAIL', ref: 'qc-changed', hash: '0'.repeat(64) });
    const r = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(r.kind).toBe('REPLAY');
    expect(c.svc.trace).not.toContain('guards:check');
  });

  it('V09-41 — authentication precedes lookup: unauth failure has no lookup trace', () => {
    const c = setup();
    c.svc.decide(UNAUTHENTICATED, c.req);
    expect(c.svc.trace).toContain('authentication:fail');
    expect(c.svc.trace).not.toContain('lookup:start');
  });

  it('V09-42 — original decidedAt fixed and complete request replay succeeds', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req }).kind).toBe('REPLAY');
  });

  it('V09-43 — regenerated decidedAt with same intent gives different fingerprint → conflict, no write', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(requestFingerprint({ ...c.req, decidedAt: T2 })).not.toBe(requestFingerprint(c.req));
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, decidedAt: T2 }).kind).toBe('IDEMPOTENCY_CONFLICT');
    expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-44 — recordedAt is server-record time, not in requestFingerprint', () => {
    const rt = freshRuntime(); beginAttempt(rt); const { attempt } = makeAwaiting(rt);
    const reg = new AuthorityRegistry(); reg.grant('ACCEPT', ACCEPT_HUMAN, GRANTOR, T0, 'x');
    let current = T2; const svc = new AcceptanceService(rt.store, reg, () => current);
    svc.setQc(attempt.attemptId, { status: 'PASS', ref: QC_REF, hash: QC_HASH });
    const req: AcceptanceRequest = { taskId: 'task-1', attemptId: attempt.attemptId, decision: 'ACCEPT', decidedBy: ACCEPT_HUMAN, decidedAt: T1, reason: 'r', qcRef: QC_REF, qcHash: QC_HASH, outputRef: attempt.outputRef!, outputHash: attempt.outputRef!.sha256 };
    const out = svc.decide(authAs(ACCEPT_HUMAN), req); expect(out.kind).toBe('ACCEPTED');
    if (out.kind === 'ACCEPTED') expect(out.decision.recordedAt).toBe(T2);
    current = '2026-12-16T00:00:03.000Z';
    expect(svc.decide(authAs(ACCEPT_HUMAN), req).kind).toBe('REPLAY');
  });

  it('V09-45 — other authenticated principal B with own decidedBy on A-owned decisionKey → generic denial, no leak', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const r = c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: OTHER_HUMAN });
    expect(r.kind).toBe('ACCESS_DENIED');
    expect(JSON.stringify(r)).not.toContain('acceptedResultId');
    expect(acceptanceCount(c.rt)).toBe(1);
  });

  it('V09-46 — generic cross-identity denial content has no decision/result/rejection references', () => {
    const c = setup(); const a = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); if (a.kind !== 'ACCEPTED') throw new Error('setup');
    const r = c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: OTHER_HUMAN });
    const s = JSON.stringify(r);
    expect(r.kind).toBe('ACCESS_DENIED');
    for (const x of [a.decision.decisionId, a.acceptedResult.resultId, a.decision.decidedBy.id, 'acceptedResultId', 'candidateRejectionId']) expect(s).not.toContain(x);
  });

  it('V09-47 — original owner A exact fingerprint replay after ownership passes', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('REPLAY');
  });

  it('V09-48 — original owner A different fingerprint → IDEMPOTENCY_CONFLICT', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(authAs(ACCEPT_HUMAN), { ...c.req, reason: 'new' }).kind).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('V09-49 — unauthenticated caller remains rejected before any decision read', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    expect(c.svc.decide(UNAUTHENTICATED, c.req).kind).toBe('AUTH_REJECTED');
    expect(c.svc.trace).not.toContain('lookup:start');
  });

  it('V09-50 — no existing decision: normal first-decision flow still works', () => {
    const c = setup();
    const out = c.svc.decide(authAs(ACCEPT_HUMAN), c.req); expect(out.kind).toBe('ACCEPTED');
    expect(c.svc.trace).toContain('authorization:allow'); expect(c.svc.trace).toContain('guards:pass');
  });

  it('V09-51 — five-class trace: Auth, ownership, idempotency, authorization, mutable guards separated in order', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const replay = c.svc.decide(authAs(ACCEPT_HUMAN), c.req);
    expect(replay.kind).toBe('REPLAY');
    expect(c.svc.trace).toContain('authentication:ok'); expect(c.svc.trace).toContain('ownership:pass'); expect(c.svc.trace).toContain('fingerprint:compare'); expect(c.svc.trace).toContain('idempotency:replay');
    expect(c.svc.trace.indexOf('authentication:ok')).toBeLessThan(c.svc.trace.indexOf('lookup:start'));
    expect(c.svc.trace.indexOf('ownership:pass')).toBeLessThan(c.svc.trace.indexOf('fingerprint:compare'));
  });

  it('V09-52 — existence side-channel: other-owned gives generic deny while absent record path may proceed → GAP-09-05 OPEN, not eliminated', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const denied = c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: OTHER_HUMAN });
    expect(denied.kind).toBe('ACCESS_DENIED');
    const c2 = setup(); const allowed = c2.svc.decide(authAs(ACCEPT_HUMAN), c2.req); expect(allowed.kind).toBe('ACCEPTED');
    expect(KNOWN_GAPS['GAP-09-05'].status).toBe('OPEN');
    expect(c.svc.trace).toContain('ownership:deny');
  });

  it('V09-53 — ownership gate before conflict and distinct from authorization; no fingerprint/authz reached for other owner', () => {
    const c = setup(); expect(c.svc.decide(authAs(ACCEPT_HUMAN), c.req).kind).toBe('ACCEPTED');
    const r = c.svc.decide(authAs(OTHER_HUMAN), { ...c.req, decidedBy: OTHER_HUMAN }); expect(r.kind).toBe('ACCESS_DENIED');
    expect(c.svc.trace).not.toContain('fingerprint:compare');
    expect(c.svc.trace).not.toContain('authorization:allow');
    expect(c.svc.trace).not.toContain('authorization:deny');
    expect(c.svc.trace).toContain('ownership:deny');
  });
});

// second helper used only in V09-11 to make a task with a pending (non-SUCCEEDED) attempt.
function setupCtx(rt: Runtime): Ctx {
  const reg = new AuthorityRegistry(); reg.grant('ACCEPT', ACCEPT_HUMAN, GRANTOR, T0, 'x');
  const svc = new AcceptanceService(rt.store, reg, () => T2);
  const a = rt.store.currentAttempt('task-1')!;
  const req: AcceptanceRequest = { taskId: 'task-1', attemptId: a.attemptId, decision: 'ACCEPT', decidedBy: ACCEPT_HUMAN, decidedAt: T1, reason: 'r', qcRef: QC_REF, qcHash: QC_HASH, outputRef: { artifactId: 'x', uri: 'artifact://x', sha256: 'a'.repeat(64), bytes: 1 }, outputHash: 'a'.repeat(64) };
  return { rt, svc, reg, req };
}
