/**
 * Minimal deterministic VAL-07 Provider call/lookup stand-in. No network, no credentials.
 * Not the VAL-14 provider contract; it exists only to count logical calls and script outcomes.
 */
export type CallOutcome =
  | { status: 'succeeded'; value: string; providerRef?: string }
  | { status: 'timeout'; delivery: 'maybe_sent' }
  | { status: 'failed'; code: string; delivery: 'not_sent' | 'maybe_sent' | 'unknown' };

export class FakeProvider {
  readonly calls: { requestId: string; logicalCallId: string }[] = [];
  readonly lookupCalls: { requestId: string; logicalCallId: string }[] = [];
  private outcomes = new Map<string, CallOutcome>();
  private lookupOutcomes = new Map<string, CallOutcome>();

  script(requestId: string, outcome: CallOutcome): void {
    this.outcomes.set(requestId, outcome);
  }

  scriptLookup(requestId: string, outcome: CallOutcome): void {
    this.lookupOutcomes.set(requestId, outcome);
  }

  invoke(requestId: string, logicalCallId: string): CallOutcome {
    this.calls.push({ requestId, logicalCallId });
    return this.outcomes.get(requestId) ?? { status: 'succeeded', value: 'ok', providerRef: `fake-ref-${requestId}` };
  }

  lookup(requestId: string, logicalCallId: string): CallOutcome {
    this.lookupCalls.push({ requestId, logicalCallId });
    return this.lookupOutcomes.get(requestId) ?? { status: 'succeeded', value: 'ok', providerRef: `fake-ref-${requestId}` };
  }

  providerCallCount(): number { return this.calls.length; }
  lookupCount(): number { return this.lookupCalls.length; }
}
