# 04 — P1 H-C02 / VAL-08 Resource-Level Fencing Remediation

## Review finding (baseline f4cd6fe7)

`research/g1-batch-c/src/lease.ts` `LeaseFence.validateWrite()` checked only the attempt's own Lease (`NO_LEASE`), owner, exact token, and expiry. It **did not compare the submitted token to the protected write resource's current max token**. Therefore a previous Attempt A with a still-unexpired Lease token 1 could pass validation after Attempt B received token 2 for the same resource. The original 24 VAL-08 tests did not exercise that unexpired-lease overlap. This is a validation/test-harness gap, not a change to H-C02's accepted semantics.

## Fix (test-only reference model)

- Added `STALE_RESOURCE_TOKEN` to `LeaseRejectReason`.
- In `validateWrite`, after owner/exact-token checks:

  `const resource = this.resourceByAttempt.get(attemptId)!;`
  `if (fencingToken < (this.maxByResource.get(resource) ?? 0)) return 'STALE_RESOURCE_TOKEN';`

- Added `authorizeWrite(attemptId, owner, fencingToken): {admitted:boolean; reason?}` — the simulated authoritative write boundary callers use before any business state change. A worker-local `expiryBoundaryValid()` true is not sufficient; resource max token 2 rejects old token 1.
- `claim()` already increments `maxByResource` per registered protected write resource (not per Task/Attempt); this now gates writes too. No H-C02 semantic expansion: token monotonic per resource and old token rejected.

## New supplementary VAL-08 tests (appended; original 24 assertions untouched)

- **V08-25 — core scenario:** same protected resource R gives A token 1, B token 2 while A's lease is still unexpired (`expiryBoundaryValid(A)===true`, `expiresAtMs=100`, clock=0). A token 1 → `STALE_RESOURCE_TOKEN`; snapshot before==after, accepted 0, attempt unchanged. B token 2 → valid/admitted. This cannot be explained by lease expiry.
- **V08-26 — per-resource sequence across Tasks/Attempts:** two different Tasks/Attempts on one shared resource get tokens 1 then 2; a third attempt on another resource gets token 1 (not 3). If tokens were per Task/Attempt the shared pair would both be 1.
- **V08-27 — isolation:** token 2 from resource-one is `WRONG_TOKEN` on resource-two; token 1 from resource-two is `STALE_RESOURCE_TOKEN` on resource-one; maxima stay 2 and 1 respectively. No cross-resource authorization.
- **V08-28 — authoritative boundary state invariance:** `authorizeWrite(A, old token 1)` returns `{admitted:false, reason:'STALE_RESOURCE_TOKEN'}` even though A's local lease fields remain apparently valid; snapshot unchanged; accepted count 0. `authorizeWrite(B, token2)` admitted; B may move to SUCCEEDED, still accepted 0 (D-09 required). Recheck old token remains stale.

**This is a test-only in-memory reference model — not Redis/DB/production fencing.** No production code/schema/config/dependency/environment changed. No new Human decision requested or inferred.
