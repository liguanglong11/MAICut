# 10 — R3→R4 Revision Report — Batch C Execution Plan (2026-12-16)

**R4 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN. R0, R1, R2 and R3 are preserved historical candidates.**

## 1. Baseline and scope

- **R3 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216`, head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`, 139 cases, directory `reports/architecture/P0.5-04-G1-BATCH-C-EXECUTION-PLAN-R3-CANDIDATE-20261216/`. No R3 file modified. R2 (`aa93d5c4…`), R1 (`391003fc…`), R0 (`1de0b018…`) preserved; main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` unchanged.
- **Only R4 issue is R4-01**: cross-identity access to an existing AcceptanceDecision. R3 said Authentication before idempotency lookup and principal must equal request `decidedBy`; but after Human A creates a decision, authenticated Human B can use B's own `decidedBy` and same `decisionKey`, fail fingerprint comparison and get `IDEMPOTENCY_CONFLICT` — thereby learning the record exists.
- All other R3 content remains: auth-before-lookup, decidedAt fixed/regen rule, requestFingerprint fields/precision; R2-01/R2-02 content; VAL-08 R1 text; all accepted decisions; H-B04/H-C01/H-C02/H-B02 OPEN; H-06 NOT GRANTED; GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-10-01 unchanged.

## 2. R4-01 — Decision ownership gate for cross-identity access

R4 adds **Decision ownership** as a class distinct from authentication, authorization, idempotency, and mutable business guards:

1. Authentication remains first: trusted test-model authentication fixture gives `authenticatedPrincipal`; request `decidedBy` is a claim, not a credential; it must match exactly; unauth/missing/forged/mismatch is rejected before any AcceptanceDecision read.
2. After authentication, query the decisionKey.
3. **If an existing decision's stored original `decidedBy` differs from authenticatedPrincipal:** return a **generic rejection** (e.g. fixed-shape `DECISION_ACCESS_DENIED`) that contains **no AcceptanceDecision/AcceptedTaskResult/CandidateRejection content or any reference** (no decisionId, acceptedResultId, candidateRejectionId, decision, decidedBy, reason, qc, hash or timestamps of that record); **must not return `IDEMPOTENCY_CONFLICT`**; no write, no business-state change. Do not fall through to fingerprint comparison or H-B04 authorization.
4. **If the existing decision belongs to the authenticated principal:** same requestFingerprint → original decision and linked references; different fingerprint → `IDEMPOTENCY_CONFLICT`.
5. **If no existing decision:** unchanged R3 first-decision path — H-B04 action-specific authorization, QC/Task/Attempt/revision/hash mutable guards, atomic write with unique-key recheck.
6. Ownership is determined from the existing decision's immutable original `decidedBy`, not from the request claimed `decidedBy`; a generic denial contains no existence statement.

**Five distinct classes (order):** Authentication → decision lookup → **Decision ownership** → **Idempotency** (owned-record fingerprint equality/conflict) → only no record: **Authorization** (H-B04 ACCEPT/REJECT lists) → **Mutable business guards** (Task/Attempt/revision/QC/hash) → atomic write. R4 does not collapse authorization into ownership, ownership into authentication, or change any H-B04 authority. It adds no global read permission and no new role.

## 3. Existence side-channel analysis — not fully eliminated; GAP-09-05 OPEN

R4 does not merely rename `IDEMPOTENCY_CONFLICT`; it adds ownership before fingerprint comparison and removes record content/reference from cross-identity responses. **Nevertheless, existence can remain observable:**

- For an existing decision owned by another, an authenticated caller always gets the generic rejection.
- If no decision exists, after authentication the first-decision path continues and may pass authorization/guards and create a decision (a success). An authenticated connected caller can therefore sometimes distinguish “other-owned existing record” from “no record” by the observable difference between that rejection and the continued first-decision path/success or guard failure.
- The denial itself is generic; response timing or other observable error-shape differences are not proven absent. R4 performs no timing measurement and claims no indistinguishability or constant-time guarantee.

**Conclusion:** R4 prevents cross-identity access to decision content and references; it **does not claim full elimination of decision-existence leakage**. This is recorded as **GAP-09-05 OPEN**. Closing it cannot be done while retaining the required “no record → normal first-decision flow” without a new visibility/response policy or global read rule. R4 does not add such a rule and does not alter H-B04/H-B02/business permissions.

**Minimal follow-up decision request (Human/ChatGPT review, not decided here):** accept the residual existence-disclosure risk for the test-only context, or authorize a separate design decision on a uniform non-disclosing response/visibility policy (and any permitted read restriction/rate limit) before production. Any latter change requires its own review. R4 adds no new Human policy, no global read permission and no H-B04 expansion.

## 4. Cases

- **R4 total 148 = R3 139 + 9**: VAL-07 43, VAL-08 24, VAL-09 53 (44+9), VAL-10 28. **All 139 R3 case IDs retained**.
- Ledger: **138 RETAINED_VERBATIM, 1 RETAINED_ADJUSTED, 9 ADDED**, all changes attributed to R4-01; `11-R3-R4-CASE-MAP.csv` is the complete 148-row ledger.
- Adjusted: **V09-31** adds “authenticated original decision owner” to the idempotency conflict case (same intent).
- Added **V09-45..53**: B with own authenticated identity accessing A's existing decisionKey → generic deny/no refs/not conflict/no write; generic response content no fields; original owner A same fingerprint replay and different fingerprint conflict retained; unauthenticated auth-first regression; no-record first-decision flow preserved; five-class trace; existence side-channel analysis (GAP-09-05, not full elimination); ownership before conflict and distinct from authorization.
- All **148 cases NOT RUN**. Original CANDIDATE-02 criteria are not changed/lowered; no production/schema/Batch B R3 changes.

## 5. Boundaried remainder

- H-B04/H-C01/H-C02/H-B02 remain OPEN. GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-10-01 unchanged. **GAP-09-05 OPEN**. H-06 Batch C NOT GRANTED.
- No accepted decision changed: CANDIDATE-02, HDR, decision-register, Batch B R3/validation/remediation/Human Acceptance, H-B01/B03, VAL-08 R1 text, R0/R1/R2/R3 files. No production code/schema/DB/config/dependency/environment changes; no test/PoC/harness; no Batch D/E/F/P0.5-05; no PR/merge/tag; main unchanged.
- Deliverables: R4 README, complete plan, revised VAL-09, 148-case matrix, R3→R4 case map/report, risks/gaps, integrity report, publication manifest. Stop after publication for ChatGPT independent review.
