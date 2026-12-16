/** Visible unresolved gaps for Batch C VAL-07/09. Never treated as decided. */
export const KNOWN_GAPS = {
  'GAP-07-02': { status: 'OPEN' as const, summary: 'D-07 does not define a Provider-call-level idempotency key; do not derive one from taskId:attemptNo; do not share across distinct calls; no provider dedupe safety claim.' },
  'GAP-09-02': { status: 'OPEN' as const, summary: 'AcceptanceDecision decisionKey/requestFingerprint contract is test-only candidate; review remains.' },
  'GAP-09-03': { status: 'OPEN' as const, summary: 'D-09 does not state who generates decidedAt; R3 test-only candidate: caller generates first request and fixes it for retry.' },
  'GAP-09-04': { status: 'OPEN' as const, summary: 'Whether permission revocation blocks read/replay of a historical idempotent result is unresolved; H-B04 does not decide it.' },
  'GAP-09-05': { status: 'OPEN' as const, summary: 'Existence side-channel remains: other-owned existing decision gets generic deny, but absent record path can continue/succeed. Not claimed eliminated; no global read/H-B04 expansion.' },
  'GAP-10-01': { status: 'OPEN' as const, summary: 'Batch/Item→Task/Attempt/Accepted test-only mapping is review-pending; no production schema claim.' },
} as const;
