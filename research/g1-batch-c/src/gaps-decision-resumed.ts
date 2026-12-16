/** Still-OPEN Batch C gaps. R4 defines these; this remediation restores GAP-09-01 and never closes any. */
export type GapStatus = 'OPEN';
export type OpenGap = { status: GapStatus; title: string; summary: string; source: string };

export const KNOWN_GAPS = {
  'GAP-07-02': {
    status: 'OPEN', title: 'Provider-call-level idempotency key undefined',
    summary: 'D-07 does not define a Provider-call-level idempotency key; do not derive one from taskId:attemptNo; do not share across distinct calls; no provider dedupe safety claim.',
    source: 'R4 02 §2.3 / R2-01',
  },
  'GAP-09-01': {
    status: 'OPEN', title: 'acceptance/rejection reason and a non-duplicating test-only AcceptanceDecision',
    summary: 'AcceptedTaskResult has no reason field and CandidateRejection.reason is optional, while the original VAL-09 criterion requires acceptedAt/By/理由齐全 (who/when/why). R1 proposes a test-only append-only AcceptanceDecision (not production schema/TaskAttempt field) covering ACCEPT and REJECT: required non-empty reason, ActorRef/UTC task/attempt/QC/output fields, 1:1 acceptedResultId or existing candidateRejectionId, one source of truth/no duplicate rejection, uniqueness/idempotency/append-only. It still requires ChatGPT/Human design review; unresolved → BLOCKED, not PASS, and no criterion is lowered.',
    source: 'R4 04 §3; 06 §128/206; 08 §2',
  },
  'GAP-09-02': {
    status: 'OPEN', title: 'AcceptanceDecision idempotency key/fingerprint contract (test-only candidate)',
    summary: 'AcceptanceDecision decisionKey/requestFingerprint contract is test-only candidate; review remains. If unresolved, no idempotency PASS claim and no vague fallback.',
    source: 'R4 04 §3.2 (R2-03)',
  },
  'GAP-09-03': {
    status: 'OPEN', title: 'decidedAt generation responsibility',
    summary: 'D-09 does not state who generates decidedAt; R3 test-only candidate: caller generates first request and fixes it for retry. If rejected, no idempotency PASS.',
    source: 'R4 04 §3.2 (R3-01)',
  },
  'GAP-09-04': {
    status: 'OPEN', title: 'permission revocation vs read/replay of historical idempotent result',
    summary: 'Whether permission revocation blocks read/replay of a historical idempotent result is unresolved; H-B04 does not decide it; revoked-read scenario not claimed PASS.',
    source: 'R4 04 §3.4 (R3-01)',
  },
  'GAP-09-05': {
    status: 'OPEN', title: 'cross-identity decision-existence side-channel residual risk',
    summary: 'Existence side-channel remains: other-owned existing decision gets generic deny, but absent record path can continue/succeed. Not claimed eliminated; no global read/H-B04 expansion; residual risk is not accepted.',
    source: 'R4 04 §3.4 (R4-01)',
  },
  'GAP-10-01': {
    status: 'OPEN', title: 'Batch/Item→Task/Attempt/Accepted test-only mapping review-pending',
    summary: 'Batch/Item→Task/Attempt/Accepted test-only mapping is review-pending; no production schema claim. Missing/rejected mapping → VAL-10 conclusion BLOCKED.',
    source: 'R4 05 §2.1 (R2-02)',
  },
} as const satisfies Record<string, OpenGap>;

export const OPEN_GAP_IDS = Object.keys(KNOWN_GAPS) as (keyof typeof KNOWN_GAPS)[];
