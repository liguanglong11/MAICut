/**
 * H-C01 accepted decision representation (Human-accepted 2026-12-16):
 * lookupSupported × requestIdempotent four-quadrant matrix; UNKNOWN != FAILED; no automatic retry.
 * Test-only policy object; no production provider behavior/interface.
 */
export type ProviderCapabilities = { lookupSupported: boolean; requestIdempotent: boolean };

export const CAPABILITY_QUADRANTS: readonly ProviderCapabilities[] = [
  { lookupSupported: true, requestIdempotent: true },
  { lookupSupported: true, requestIdempotent: false },
  { lookupSupported: false, requestIdempotent: true },
  { lookupSupported: false, requestIdempotent: false },
];

export type TimeoutPolicy = {
  lookupAllowed: boolean;
  automaticRetry: false;
  startsUnknown: true;
  manualRequired: boolean;
};
/** Accepted H-C01 4-quadrant rule: query allowed iff lookupSupported; no auto retry anywhere. */
export function timeoutPolicy(c: ProviderCapabilities): TimeoutPolicy {
  return {
    lookupAllowed: c.lookupSupported,
    automaticRetry: false,
    startsUnknown: true,
    manualRequired: !c.lookupSupported,
  };
}

export type LookupOutcome = 'found-success' | 'found-failure' | 'in-progress' | 'not-found' | 'ambiguous' | 'lookup-error';
export type LookupDecision = {
  resultingAttemptState: 'SUCCEEDED' | 'FAILED' | 'UNKNOWN';
  automaticRetry: false;
  retryCanBeConsideredByExplicitPolicy: boolean;
  manualRequired: boolean;
  acceptedAllowed: false;
};
/** Accepted lookup-result handling: UNKNOWN is distinct from FAILED and never auto-accepted. */
export function lookupDecision(outcome: LookupOutcome): LookupDecision {
  switch (outcome) {
    case 'found-success':
      return { resultingAttemptState: 'SUCCEEDED', automaticRetry: false, retryCanBeConsideredByExplicitPolicy: false, manualRequired: false, acceptedAllowed: false };
    case 'found-failure':
      return { resultingAttemptState: 'FAILED', automaticRetry: false, retryCanBeConsideredByExplicitPolicy: true, manualRequired: false, acceptedAllowed: false };
    case 'in-progress':
      return { resultingAttemptState: 'UNKNOWN', automaticRetry: false, retryCanBeConsideredByExplicitPolicy: false, manualRequired: true, acceptedAllowed: false };
    case 'not-found':
    case 'ambiguous':
    case 'lookup-error':
      return { resultingAttemptState: 'UNKNOWN', automaticRetry: false, retryCanBeConsideredByExplicitPolicy: false, manualRequired: true, acceptedAllowed: false };
  }
}
