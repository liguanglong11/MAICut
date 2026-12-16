/** Batch C VAL-08 test-only lease/fencing reference model. No Redis/DB/production. */
export type Lease = { owner: string; expiresAtMs: number; fencingToken: number };
export type LeaseSnapshot = { leases: [] | [string, Lease][]; maxByResource: [] | [string, number][]; resourceByAttempt: [] | [string, string][]; startMs: number };
export type LeaseClaimResult = { ok: true; lease: Lease } | { ok: false; reason: 'LIVE_LEASE' | 'UNKNOWN_ATTEMPT' };
export type LeaseRejectReason = 'NO_LEASE' | 'WRONG_OWNER' | 'WRONG_TOKEN' | 'STALE_RESOURCE_TOKEN' | 'EXPIRED' | 'NOT_REGISTERED';

export class LeaseFence {
  static readonly TOKEN_DOMAIN = 'protected-write-resource';
  private leases = new Map<string, Lease>();
  private maxByResource = new Map<string, number>();
  private resourceByAttempt = new Map<string, string>();
  private now: () => number;

  constructor(nowMs: () => number = () => 0) { this.now = nowMs; }

  register(resourceId: string, attemptId: string): void { this.resourceByAttempt.set(attemptId, resourceId); }

  claim(attemptId: string, owner: string, ttlMs: number): LeaseClaimResult {
    const resource = this.resourceByAttempt.get(attemptId);
    if (!resource) return { ok: false, reason: 'UNKNOWN_ATTEMPT' };
    const cur = this.leases.get(attemptId);
    if (cur && this.now() < cur.expiresAtMs) return { ok: false, reason: 'LIVE_LEASE' };
    const next = (this.maxByResource.get(resource) ?? 0) + 1;
    const lease: Lease = { owner, expiresAtMs: this.now() + ttlMs, fencingToken: next };
    this.leases.set(attemptId, lease);
    this.maxByResource.set(resource, next);
    return { ok: true, lease: { ...lease } };
  }

  get(attemptId: string): Lease | undefined { const l = this.leases.get(attemptId); return l ? { ...l } : undefined; }
  maxToken(resourceId: string): number { return this.maxByResource.get(resourceId) ?? 0; }

  /** Returns null if valid; otherwise the deterministic rejection reason. */
  validateWrite(attemptId: string, owner: string, fencingToken: number): LeaseRejectReason | null {
    if (!this.resourceByAttempt.has(attemptId)) return 'NOT_REGISTERED';
    const l = this.leases.get(attemptId);
    if (!l) return 'NO_LEASE';
    if (l.owner !== owner) return 'WRONG_OWNER';
    if (l.fencingToken !== fencingToken) return 'WRONG_TOKEN';
    // H-C02 remediation: the simulated authoritative boundary must also compare against the
    // protected write resource's current max token. A valid-looking (unexpired) old lease is
    // not enough once a later token has been issued for the same resource.
    const resource = this.resourceByAttempt.get(attemptId)!;
    if (fencingToken < (this.maxByResource.get(resource) ?? 0)) return 'STALE_RESOURCE_TOKEN';
    if (!(this.now() < l.expiresAtMs)) return 'EXPIRED';
    return null;
  }

  /** Simulated authoritative write gate: callers may mutate business state only with admitted=true. */
  authorizeWrite(attemptId: string, owner: string, fencingToken: number): { admitted: boolean; reason?: LeaseRejectReason } {
    const reason = this.validateWrite(attemptId, owner, fencingToken);
    return reason === null ? { admitted: true } : { admitted: false, reason };
  }

  expiryBoundaryValid(attemptId: string): boolean {
    const l = this.leases.get(attemptId); return !!l && this.now() < l.expiresAtMs;
  }

  snapshot(): LeaseSnapshot {
    return { leases: [...this.leases].map(([k, v]) => [k, { ...v }] as [string, Lease]), maxByResource: [...this.maxByResource].map(([k, v]) => [k, v] as [string, number]), resourceByAttempt: [...this.resourceByAttempt].map(([k, v]) => [k, v] as [string, string]), startMs: this.now() };
  }
  static fromSnapshot(s: LeaseSnapshot, nowMs: () => number): LeaseFence {
    const f = new LeaseFence(nowMs);
    for (const [k, v] of s.leases) f.leases.set(k, { ...v });
    for (const [k, v] of s.maxByResource) f.maxByResource.set(k, v);
    for (const [k, v] of s.resourceByAttempt) f.resourceByAttempt.set(k, v);
    return f;
  }
}
