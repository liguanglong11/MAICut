/** Batch C VAL-08 test-only retry classifier/planner. No production retry transport. */
export type RetryClass = 'transient' | 'permanent';
export function classifyRetry(code: string): RetryClass {
  return ['TIMEOUT', 'NETWORK', 'TRANSIENT', 'RATE_LIMITED'].includes(code) ? 'transient' : 'permanent';
}
export type RetryPlan = { retry: boolean; delayMs?: number; reason?: string; deadLetter?: boolean };
export class RetryPlanner {
  attempts = 0;
  readonly history: RetryPlan[] = [];
  constructor(public readonly maxRetries = 2, public readonly baseDelayMs = 100) {}
  onFailure(code: string): RetryPlan {
    const c = classifyRetry(code);
    if (c === 'permanent') {
      const p: RetryPlan = { retry: false, reason: 'PERMANENT_ERROR' };
      this.history.push(p); return p;
    }
    if (this.attempts >= this.maxRetries) {
      const p: RetryPlan = { retry: false, deadLetter: true, reason: 'RETRY_EXHAUSTED' };
      this.history.push(p); return p;
    }
    this.attempts += 1;
    const p: RetryPlan = { retry: true, delayMs: this.baseDelayMs * 2 ** (this.attempts - 1) };
    this.history.push(p); return p;
  }
}
export type DeadLetter = { attemptId: string; reason: string; lastError: string; manualRetryEntry: string; createdAtMs: number };
export function makeDeadLetter(attemptId: string, lastError: string, createdAtMs: number): DeadLetter {
  return { attemptId, reason: 'RETRY_EXHAUSTED', lastError, manualRetryEntry: `manual-retry:${attemptId}`, createdAtMs };
}
