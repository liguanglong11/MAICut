# 10 — R2→R3 Revision Report — Batch C Execution Plan (2026-12-16)

**R3 CANDIDATE — NOT APPROVED / NOT AUTHORIZED / NOT RUN. R0, R1 and R2 are preserved historical candidates.**

## 1. Baseline and scope

- **R2 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216`, head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`, 131 cases, directory `reports/architecture/P0.5-04-G1-BATCH-C-EXECUTION-PLAN-R2-CANDIDATE-20261216/`. No R2 file modified. R1 (`391003fc…`) and R0 (`1de0b018…`) also preserved; main `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` unchanged.
- **Only R3 change is R3-01**: R2-03's missing authentication boundary and the `decidedAt` replay rule. All other R2 content is retained: R2-01 VAL-07 six identity layers and GAP-07-02; R2-02 VAL-10 execution/acceptance separation, deterministic BatchSummary, test-only Batch/Item mapping and GAP-10-01; R2-03 decisionKey/fingerprint/shared namespace relationship; VAL-08 R1 text verbatim; H-B04/H-C01/H-C02/H-B02 OPEN; H-06 NOT GRANTED.
- Authority remainder: CANDIDATE-02 original criteria unchanged; VAL-06 accepted; Batch B R3/validation/remediation/Human Acceptance unchanged; H-B01/B03 unchanged. No accepted decision changed. No production code/schema/DB/config/dependency/environment changes; no test/PoC/harness.

## 2. R3-01 — three separate check classes, with authentication first

R2's sequence was: validate shape/fingerprint → lookup by decisionKey → return original or conflict → only if none, H-B04 authorization/QC/state guards. That sequence **omitted authentication**. R3 makes three classes explicit and immutable in the test-only contract (`04` §3.3):

| Class | Must check | When | On failure |
|---|---|---|---|
| **A. Authentication** | trusted test-model authentication fixture yields an `authenticatedPrincipal` (human ActorRef/stable id); request `decidedBy` is only a claim, not a credential; it must exactly match principal. Reject missing/unauthenticated/forged/mismatch. | **Before reading existing AcceptanceDecision or returning idempotent result.** Never bypass because decisionKey exists. | Reject; no decision/acceptedResultId/candidateRejectionId, no existence/result leak, no write, no business-state change. |
| **B. Authorization** | H-B04 action allowlist: ACCEPT uses ACCEPT list; REJECT uses REJECT list. Do not assume same group; no role inheritance. | **Only first creation when no existing decision exists.** Exact-fingerprint replay by same authenticated original caller is not a new ACCEPT/REJECT operation. Other identity fails A. | No decision/no state change. Whether permission revocation affects read/replay of old result = GAP-09-04 (not decided; do not widen/narrow H-B04). |
| **C. Mutable business guards** | current Task/Attempt state, revision, QC status, current candidate eligibility, output hash, etc. | **Only when no existing decision exists.** Existing same-fingerprint replay does not re-run them. | No write; normal reject/conflict. |

**Mandatory order:** **A Authentication → lookup existing by decisionKey → only no existing: B H-B04 authorization → C mutable guards → atomic create/unique-key recheck**. This preserves R2's principle that an existing idempotent result precedes current revision/state guards, while explicitly saying that principle never permits auth to be skipped. No Batch B R3 API name/production model is copied or changed.

**Replay by authenticated original principal:** exact fingerprint returns original decision and its `acceptedResultId`/`candidateRejectionId`; no new record, state mutation, extra accepted/rejection or side effect. Same key/different fingerprint → `IDEMPOTENCY_CONFLICT`, no write. An unauthenticated caller using an existing decisionKey + exact fingerprint is rejected **without lookup result**; an authenticated principal unequal to `decidedBy` is likewise rejected; an existing key cannot authenticate anyone.

**GAP-09-04 OPEN (not decided by R3):** whether H-B04 permission revocation removes the *former authorized* Human's ability to read/replay their older idempotent result is unresolved. R3 records it, does not assume allow/deny and does not automatically expand/shrink H-B04. A revoked-read case is not claimed PASS; H-B04 remains OPEN for the underlying authority/revocation rules.

## 3. R3 decidedAt replay rule (fingerprint field set/precision unchanged from R2)

- `decidedAt` remains a request field included in `requestFingerprint` exactly as in R2: SHA-256 of canonical JSON with the same fields/precision. No field, format precision, or normalization change.
- **R3 candidate test-only rule:** first operation's caller generates `decidedAt` and fixes it in the original request. If that request times out or its response is lost, retry must resubmit the **entire original request, including the original decidedAt**.
- Regenerating `decidedAt` produces a different fingerprint → `IDEMPOTENCY_CONFLICT`; the server must not secretly overwrite/normalize it to the original time.
- `recordedAt` remains server record time and is not part of requestFingerprint. Replay returns the original record's recordedAt; it does not add a new record.
- If the responsibility of who generates `decidedAt` is not accepted, **GAP-09-03 OPEN** remains and no idempotency PASS claim is allowed. This is a test-only contract candidate, not an accepted D-09 amendment.

## 4. Cases

- **R3 total 139**: VAL-07 43, VAL-08 24 (unchanged), VAL-09 44 (36+8), VAL-10 28. **All 131 R2 cases retained**, none deleted or lowered.
- Change ledger: **127 RETAINED_VERBATIM, 4 RETAINED_ADJUSTED, 8 ADDED**, source R3-01. `11-R2-R3-CASE-MAP.csv` is the complete 139-row ledger.
- **4 adjusted:** V09-30, V09-31, V09-32, V09-35 — text precondition `authenticated original principal`/authenticated caller added; their idempotency/conflict/replay intent is unchanged.
- **8 added V09-37..44:**
  - V09-37 unauthenticated caller using existing decisionKey + exactly same fingerprint → reject before lookup, no decision/ref returned, no leak/no write.
  - V09-38 authenticated principal != decidedBy → reject before lookup, no leak/no write.
  - V09-39 authenticated original principal exact request replay → returns original, no duplicate record.
  - V09-40 after Task state/revision/QC change, original authenticated principal replays → returns original without re-running mutable guards.
  - V09-41 instrumentation: no decision read/lookup before authentication; auth failure yields no sensitive IDs.
  - V09-42 original request including same decidedAt replay → same fingerprint, original, no new record.
  - V09-43 same decision intent but regenerated decidedAt → fingerprint diff, IDEMPOTENCY_CONFLICT, no write/normalisation.
  - V09-44 recordedAt is server record time, not in fingerprint; response returns original recordedAt, no new record.
- All 139 cases **NOT RUN**; R3 adds no new dependency edge. Test-only contract only; no production code/schema/Batch B R3 change.

## 5. No other changes / open status

- R2 content retained verbatim except R3 changes `04` §3.2/§3.3 and `06`; 00/01/07/08/09/report metadata updated for R3. VAL-08 `03` still exactly R1 text (same SHA `349fda6e…`); R2 text retains its own status.
- Open unchanged: **H-B04/H-C01/H-C02/H-B02 OPEN; H-06 Batch C NOT GRANTED; GAP-07-02/GAP-09-02/GAP-10-01 OPEN/review**. New: **GAP-09-03** (decidedAt responsibility) and **GAP-09-04** (revocation vs historical result read/replay) OPEN / not claimed PASS.
- No accepted decision changed: CANDIDATE-02 criteria, VAL-06, Batch B R3/validation/remediation/acceptance, H-B01/B03, HDR, decision-register, VAL-08 R1 text, R0/R1/R2 files.
- Deliverables: R3 README; full plan files; this report; `11-R2-R3-CASE-MAP.csv`; 139-case matrix; SHA-256/integrity report; publication manifest. No execution, no production change, no PR/merge/tag; stop after publication for ChatGPT review.
