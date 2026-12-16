/** Visible unresolved design gaps for Batch C VAL-07 (never treated as decided). */
export const KNOWN_GAPS = {
  'GAP-07-02': {
    status: 'OPEN' as const,
    summary: 'D-07 does not define a Provider-call-level idempotency key; do not derive one from taskId:attemptNo; do not share across distinct calls; no provider dedupe safety claim.',
  },
} as const;
