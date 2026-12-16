/** Batch C VAL-09 test-only AcceptanceDecision/acceptance reference model. No production schema/DB/API. */
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { InMemoryBusinessStore, StoreError } from './batch-b-store';
import type { AcceptedTaskResult, ActorRef, ArtifactRef, CandidateRejection } from './batch-b-model';

export type DecisionAction = 'ACCEPT' | 'REJECT';
export type AuthContext = { authenticated: boolean; principal: ActorRef | null };
export const authAs = (actor: ActorRef): AuthContext => ({ authenticated: true, principal: actor });
export const UNAUTHENTICATED: AuthContext = { authenticated: false, principal: null };
export function sameActor(a: ActorRef | null | undefined, b: ActorRef | null | undefined): boolean { return isDeepStrictEqual(a, b); }
export function sha256(s: string): string { return createHash('sha256').update(s).digest('hex'); }
export function qcHashFor(ref: string): string { return sha256('QC:' + ref); }
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(o[k])).join(',') + '}';
}

export type AcceptanceRequest = {
  taskId: string; attemptId: string; decision: DecisionAction;
  decidedBy: ActorRef; decidedAt: string; reason: string;
  qcRef: string; qcHash: string; outputRef: ArtifactRef; outputHash: string;
};
export const requestFingerprintVersion = 1 as const;
export function requestFingerprint(req: AcceptanceRequest): string {
  return sha256(canonicalJson({
    schemaVersion: 1, taskId: req.taskId, attemptId: req.attemptId, decision: req.decision,
    decidedBy: req.decidedBy, decidedAt: req.decidedAt, reason: req.reason,
    qcRef: req.qcRef, qcHash: req.qcHash, outputRef: req.outputRef, outputHash: req.outputHash,
  }));
}
export function decisionKey(taskId: string, attemptId: string): string { return taskId + ':' + attemptId; }

export type AcceptanceDecision = {
  decisionId: string; decisionKey: string;
  requestFingerprint: string; requestFingerprintVersion: 1;
  taskId: string; attemptId: string; decision: DecisionAction;
  decidedBy: ActorRef; decidedAt: string; reason: string;
  qcRef: string; qcHash: string; outputRef: ArtifactRef; outputHash: string;
  acceptedResultId?: string; candidateRejectionId?: string;
  recordedAt: string; source: 'acceptance-api';
};

export type DecisionOutcome =
  | { kind: 'ACCEPTED'; decision: AcceptanceDecision; acceptedResult: AcceptedTaskResult }
  | { kind: 'REJECTED'; decision: AcceptanceDecision; rejection: CandidateRejection }
  | { kind: 'REPLAY'; decision: AcceptanceDecision; acceptedResult?: AcceptedTaskResult; rejection?: CandidateRejection }
  | { kind: 'ACCESS_DENIED'; code: 'DECISION_ACCESS_DENIED' }
  | { kind: 'AUTH_REJECTED'; code: 'AUTHENTICATION_FAILED' }
  | { kind: 'AUTHORIZATION_DENIED'; code: 'NOT_AUTHORIZED_FOR_ACTION' }
  | { kind: 'IDEMPOTENCY_CONFLICT'; code: 'IDEMPOTENCY_CONFLICT' }
  | { kind: 'INVALID'; code: string };

export type GrantRecord = { action: DecisionAction; actor: ActorRef; grantedBy: ActorRef; grantedAt: string; evidence: string };
export type RevokeRecord = { action: DecisionAction; actor: ActorRef; revokedBy: ActorRef; revokedAt: string; evidence: string };
export class AuthorityRegistry {
  private allowlists = new Map<DecisionAction, Set<string>>([['ACCEPT', new Set()], ['REJECT', new Set()]]);
  readonly grants: GrantRecord[] = [];
  readonly revocations: RevokeRecord[] = [];
  grant(action: DecisionAction, actor: ActorRef, by: ActorRef, at: string, evidence: string): void {
    if (actor.kind !== 'human' || by.kind !== 'human') throw new Error('only human authority');
    this.allowlists.get(action)!.add(actor.id);
    this.grants.push({ action, actor: structuredClone(actor), grantedBy: structuredClone(by), grantedAt: at, evidence });
  }
  revoke(action: DecisionAction, actor: ActorRef, by: ActorRef, at: string, evidence: string): void {
    if (by.kind !== 'human') throw new Error('only human revocation');
    this.allowlists.get(action)!.delete(actor.id);
    this.revocations.push({ action, actor: structuredClone(actor), revokedBy: structuredClone(by), revokedAt: at, evidence });
  }
  isAllowed(action: DecisionAction, actor: ActorRef | null | undefined): boolean {
    return !!actor && actor.kind === 'human' && this.allowlists.get(action)!.has(actor.id);
  }
}

type QcSnapshot = { status: 'PASS' | 'FAIL'; ref: string; hash: string };

export class AcceptanceService {
  readonly decisions: AcceptanceDecision[] = [];
  readonly trace: string[] = [];
  readonly externalOutcomes: DecisionOutcome[] = [];
  private qc = new Map<string, QcSnapshot>();
  private seq = 0;
  constructor(public store: InMemoryBusinessStore, public authority: AuthorityRegistry, public now: () => string = () => '2026-12-16T00:00:01.000Z') {}

  setQc(attemptId: string, snap: QcSnapshot): void { this.qc.set(attemptId, snap); }
  getDecision(taskId: string, attemptId: string): AcceptanceDecision | undefined { return this.decisions.find((d) => d.decisionKey === decisionKey(taskId, attemptId)); }
  acceptedFor(taskId: string): AcceptedTaskResult | undefined { return this.store.getAcceptedByTask(taskId); }

  private invalid(code: string): DecisionOutcome { return { kind: 'INVALID', code }; }

  decide(auth: AuthContext | null | undefined, rawReq: AcceptanceRequest): DecisionOutcome {
    this.trace.length = 0;
    this.trace.push('authentication:start');
    if (!auth || !auth.authenticated || !auth.principal) { this.trace.push('authentication:fail'); return { kind: 'AUTH_REJECTED', code: 'AUTHENTICATION_FAILED' }; }
    if (auth.principal.kind !== 'human') { this.trace.push('authentication:fail'); return { kind: 'AUTH_REJECTED', code: 'AUTHENTICATION_FAILED' }; }
    if (!sameActor(auth.principal, rawReq?.decidedBy)) { this.trace.push('authentication:fail'); return { kind: 'AUTH_REJECTED', code: 'AUTHENTICATION_FAILED' }; }
    this.trace.push('authentication:ok');
    const req = rawReq;
    if (!req.taskId || !req.attemptId || !req.reason?.trim() || !req.decidedAt || !req.qcRef || !req.qcHash || !req.outputHash || !req.outputRef) {
      this.trace.push('request:invalid'); return this.invalid('MISSING_REQUIRED_REQUEST_FIELD');
    }
    const fp = requestFingerprint(req);
    const key = decisionKey(req.taskId, req.attemptId);
    this.trace.push('lookup:start');
    const existing = this.decisions.find((d) => d.decisionKey === key);
    this.trace.push('lookup:done');
    if (existing) {
      this.trace.push('ownership:check');
      if (!sameActor(existing.decidedBy, auth.principal)) { this.trace.push('ownership:deny'); return { kind: 'ACCESS_DENIED', code: 'DECISION_ACCESS_DENIED' }; }
      this.trace.push('ownership:pass');
      this.trace.push('fingerprint:compare');
      if (existing.requestFingerprint === fp) {
        this.trace.push('idempotency:replay');
        const accepted = existing.acceptedResultId ? this.store.getAcceptedByTask(existing.taskId) : undefined;
        const rejection = existing.candidateRejectionId ? this.store.getTask(existing.taskId)?.candidateRejections.find((r) => r.rejectionId === existing.candidateRejectionId) : undefined;
        const out: DecisionOutcome = { kind: 'REPLAY', decision: existing, ...(accepted ? { acceptedResult: accepted } : {}), ...(rejection ? { rejection } : {}) };
        this.externalOutcomes.push(out); return out;
      }
      this.trace.push('idempotency:conflict');
      return { kind: 'IDEMPOTENCY_CONFLICT', code: 'IDEMPOTENCY_CONFLICT' };
    }
    this.trace.push('no_existing');
    if (!this.authority.isAllowed(req.decision, auth.principal)) { this.trace.push('authorization:deny'); return { kind: 'AUTHORIZATION_DENIED', code: 'NOT_AUTHORIZED_FOR_ACTION' }; }
    this.trace.push('authorization:allow');
    this.trace.push('guards:check');
    const g = this.mutableGuards(req, auth.principal);
    if (g) { this.trace.push('guards:fail'); return this.invalid(g); }
    this.trace.push('guards:pass');

    const beforeStore = this.store.snapshot();
    const beforeDecisions = this.decisions.length;
    try {
      let outcome: DecisionOutcome;
      if (req.decision === 'ACCEPT') {
        const attempt = this.store.getAttempt(req.attemptId)!;
        const prepared: AcceptedTaskResult = {
          schemaVersion: 1, resultId: `result-${this.seq + 1}-${req.taskId}`, taskId: req.taskId, attemptId: req.attemptId,
          outputRef: attempt.outputRef!, hash: req.outputHash, acceptedAt: req.decidedAt, acceptedBy: req.decidedBy,
          qc: { status: 'PASS', reportRef: req.qcRef, findings: [req.qcHash] },
        };
        const r = this.store.appendAcceptedResult(prepared).result;
        const decision: AcceptanceDecision = {
          decisionId: `decision-${this.seq + 1}`, decisionKey: key, requestFingerprint: fp, requestFingerprintVersion: 1,
          taskId: req.taskId, attemptId: req.attemptId, decision: 'ACCEPT', decidedBy: structuredClone(req.decidedBy), decidedAt: req.decidedAt,
          reason: req.reason, qcRef: req.qcRef, qcHash: req.qcHash, outputRef: structuredClone(req.outputRef), outputHash: req.outputHash,
          acceptedResultId: r.resultId, recordedAt: this.now(), source: 'acceptance-api',
        };
        this.seq += 1;
        this.decisions.push(Object.freeze(decision));
        outcome = { kind: 'ACCEPTED', decision, acceptedResult: structuredClone(r) };
      } else {
        const task = this.store.getTask(req.taskId)!;
        const rr = this.store.rejectCurrentCandidate({ taskId: req.taskId, attemptId: req.attemptId, actor: req.decidedBy, reason: req.reason, expectedRevision: task.revision });
        const decision: AcceptanceDecision = {
          decisionId: `decision-${this.seq + 1}`, decisionKey: key, requestFingerprint: fp, requestFingerprintVersion: 1,
          taskId: req.taskId, attemptId: req.attemptId, decision: 'REJECT', decidedBy: structuredClone(req.decidedBy), decidedAt: req.decidedAt,
          reason: req.reason, qcRef: req.qcRef, qcHash: req.qcHash, outputRef: structuredClone(req.outputRef), outputHash: req.outputHash,
          candidateRejectionId: rr.rejection.rejectionId, recordedAt: this.now(), source: 'acceptance-api',
        };
        this.seq += 1;
        this.decisions.push(Object.freeze(decision));
        outcome = { kind: 'REJECTED', decision, rejection: structuredClone(rr.rejection) };
      }
      this.trace.push('write:success');
      this.externalOutcomes.push(outcome);
      return outcome;
    } catch (e) {
      this.store = new InMemoryBusinessStore(beforeStore, this.now);
      this.decisions.length = beforeDecisions;
      this.trace.push('write:fault');
      if (e instanceof StoreError) return this.invalid(e.code);
      throw e;
    }
  }

  private mutableGuards(req: AcceptanceRequest, actor: ActorRef): string | null {
    const t = this.store.getTask(req.taskId); if (!t) return 'TASK_NOT_FOUND';
    const a = this.store.getAttempt(req.attemptId); if (!a) return 'ATTEMPT_NOT_FOUND';
    if (a.taskId !== req.taskId) return 'WRONG_ATTEMPT_TASK';
    if (t.status !== 'AWAITING_ACCEPTANCE') return 'TASK_NOT_AWAITING_ACCEPTANCE';
    if (this.store.currentAttempt(req.taskId)?.attemptId !== req.attemptId) return 'ATTEMPT_NOT_CURRENT';
    if (a.status !== 'SUCCEEDED') return 'ATTEMPT_NOT_SUCCEEDED';
    if (!a.outputRef) return 'OUTPUT_MISSING';
    if (a.outputRef.sha256 !== req.outputHash) return 'OUTPUT_HASH_MISMATCH';
    if (!req.outputRef || req.outputRef.sha256 !== req.outputHash) return 'OUTPUT_REF_HASH_MISMATCH';
    const q = this.qc.get(req.attemptId); if (!q) return 'QC_MISSING'; if (q.status !== 'PASS') return 'QC_NOT_PASS';
    if (q.ref !== req.qcRef || q.hash !== req.qcHash) return 'QC_MISMATCH';
    if (this.store.getAcceptedByTask(req.taskId)) return 'ALREADY_ACCEPTED';
    if (this.store.getTask(req.taskId)!.candidateRejections.some((r) => r.attemptId === req.attemptId)) return 'ALREADY_REJECTED';
    if (!sameActor(actor, req.decidedBy)) return 'ACTOR_MISMATCH';
    return null;
  }
}
