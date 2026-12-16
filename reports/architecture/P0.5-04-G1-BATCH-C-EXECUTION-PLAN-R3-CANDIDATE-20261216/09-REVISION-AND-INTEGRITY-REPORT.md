# 09 — Batch C R3 Candidate Revision and SHA-256 Integrity Report (2026-12-16)

**STATUS: R3 CANDIDATE PREPARED FOR CHATGPT REVIEW — NOT ACCEPTED / NOT AUTHORIZED / NOT RUN.**

This is the **R3 revision** of the Batch C execution plan, addressing only **R3-01: R2-03 AcceptanceDecision replay authentication boundary and decidedAt replay rule**. **R0, R1 and R2 are preserved untouched**; R3 is a new directory, not an overwrite.

## 1. Baseline verification (accepted sources and R2 untouched)

- **main** at preparation: `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; **R3 review branch**: `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216` (from main base).
- **R2 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r2-candidate-20261216`, head `aa93d5c4e01d2180772b5f9ce5a52d3828022ffa`, 131 cases. **R1 preserved**: `391003fcdbcc1b5cd3cb092dd8f96d2beba6c719`, 109 cases. **R0 preserved**: `1de0b01824f6adc03aa6f772da3a9202cf825349`.
- CANDIDATE-02 SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`, commit `3436660878d2d83a51ffd4f782e59aab17172b6f`; CANDIDATE-02 Human Acceptance Record `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`; G1 HDR `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`; decision-register `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef`.
- Batch B R3/validation/remediation mains `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413`; Human Acceptance commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; VAL-06 19/19 accepted remains prerequisite.
- R3 rechecked the R2 `04` §3.2 ordering (it lacked authentication) and R2 requestFingerprint list (includes `decidedAt`); the accepted Batch B R3 idempotency principle (existing idempotent result before current revision/state guard) was considered, not copied as production API.
- No accepted decision changed: H-B04/H-C01/H-C02/H-B02 OPEN; H-06 NOT GRANTED. No HDR/decision-register/CANDIDATE-02/Batch B/earlier histories/R0/R1/R2 file modified; main untouched.
- **VAL-08** remains R1 text verbatim (`03` SHA `349fda6e…`, same R1/R2), unchanged.

## 2. R3-01 — what changed

- Added **A Authentication before idempotency lookup**: trusted test authentication fixture yields `authenticatedPrincipal` (Human ActorRef/stable id); request `decidedBy` is only a claim, not a credential, must exactly match principal; missing/unauthenticated/forged/mismatch rejected before any AcceptanceDecision read; existing decisionKey cannot bypass; no result/existence leak; no write.
- **B Authorization only when no existing decision**: H-B04 ACCEPT/REJECT action allowlist for first creation; no assumed same group/no role inheritance. Same authenticated original caller exactly replaying is not a new action and does not re-run H-B04; other identity fails authentication. Permission revocation effect on reading a historical idempotent result is unresolved → **GAP-09-04 OPEN**; do not expand/narrow H-B04.
- **C Mutable business guards only when no existing decision**: order **A auth → idempotency lookup → C Task/Attempt state/revision/QC/hash guards**. Existing same fingerprint returns original without re-running mutable guards; different fingerprint → IDEMPOTENCY_CONFLICT; none → B authz + C guards + atomic write + unique-key recheck.
- **`decidedAt` replay rule (field set/precision unchanged)**: caller generates on first request and fixes; after timeout/lost response, retry reuses entire original request incl. original `decidedAt`; regeneration gives different fingerprint → IDEMPOTENCY_CONFLICT, no silent overwrite/normalization. `recordedAt` remains server time and is not in fingerprint. **GAP-09-03 OPEN** (decidedAt responsibility review candidate).
- All R2 other content retained: R2-01 six identity layers/GAP-07-02; R2-02 executionState vs acceptance, acceptedItemResultId pointer, deterministic BatchSummary, test-only Batch/Item mapping/GAP-10-01; R2-03 decisionKey/shared namespace/fingerprint; no H-B02 change/no new revocation policy.
- R3 adds **V09-37..44**; adjusts V09-30/31/32/35 to authentication precondition; total **139**. Cases new 8, adjusted 4, retained 127; all 131 R2 IDs retained. All **NOT RUN**.

## 3. Required-content completeness

| Requirement | Where covered |
|---|---|
| R3 README | `00`; 10 |
| Complete R3 plan files | `00`–`08` (R2 text retained except R3 04/06; 02/03/05 text retained) |
| R2→R3 Revision Report | `10-R2-R3-REVISION-REPORT.md` |
| R2→R3 Case Map | `11-R2-R3-CASE-MAP.csv` (139 rows; 127 verbatim, 4 adjusted, 8 added) |
| Complete test matrix | `06` 139 cases; R3 new V09-37..44 |
| SHA-256 / Integrity Report | this `09` + manifest |
| Publication Manifest | `12-PUBLICATION-MANIFEST.csv` (after upload; 00–11 rows; not self-listed) |
| All 139 cases expected/allowed/forbidden/evidence | `06` §§1–5 |
| Human decisions/risks/effort | `07`; R3 gives GAP-09-03/04 |
| Restrictions/gates | `08`; H-06 NOT GRANTED; no execution |

## 4. Open items (not decided by R3)

1. **H-B04 OPEN** (four questions: who ACCEPT/who REJECT/same group?/record-revoke); **H-C01 OPEN**; **H-C02 OPEN**; **H-B02 OPEN**; **H-06 Batch C NOT GRANTED**.
2. **GAP-07-02 OPEN** (Provider-call-level idempotency key undefined; no invented rule); **GAP-09-02 OPEN** (AcceptanceDecision key/fingerprint review); **GAP-10-01 OPEN** (Batch/Item mapping review).
3. **GAP-09-03 OPEN** — D-09 does not state decidedAt generation responsibility; R3 candidate: caller generates first request fixed; if rejected no idempotency PASS.
4. **GAP-09-04 OPEN** — revocation vs read/replay historical idempotent result unresolved; not expanded/narrowed H-B04; revoked-read scenario not claimed PASS.
5. **GAP-09-01** design-review AcceptanceDecision/reason (R1) and **GAP-07-01** AttemptCallEvidence (R1) remain design-review responses, not approved.
6. All **139 cases NOT RUN**; no tests/PoC/harness; no production code/schema/DB/config/dependency/environment; no Batch D/E/F/P0.5-05.

## 5. File identity at this R3 candidate (pre-manifest)

SHA-256 over final R3 content before publication. `09` cannot self-hash; `12-PUBLICATION-MANIFEST.csv` will list 00–11 + immutable commits/URLs (not itself).

| File | Lines | Bytes | SHA-256 |
|---|---:|---:|---|
| `00-README.md` | 85 | 9,622 | `78d41f7733ff52a25acddf8009f6378523b847031608f25f36471481f198d07c` |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | 114 | 14,582 | `e385717f8ef0ca2260089ffdd14c5bc101340fe96cbba4a5e04d41fa792b757f` |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | 136 | 19,934 | `dfea54400a9eacefac5c1697c9db20ad83016bac7fce238387e572ce87bf7024` |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | 68 | 9,435 | `349fda6ea86d2365701b777fab291aca0c33aab90e69bd85b7219ee74369ed5c` |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | 131 | 21,219 | `d69ea29c84bc922bf9f6621bacfa2eed00ade3b4049ceb682a42e8246c677100` |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | 86 | 13,051 | `45a72b10fa2cd2caf679c054c2179f751db22610de41045dd02541bf5b8f62ee` |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 239 | 48,170 | `f6b7d8b37e3b54fadaadad614deccafaf5ed288cbace271044a5ece8f83f5463` |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | 90 | 13,722 | `3e86cf69c4a3ea09f10b4c8718818c2543e5cab8ebcc34dbe326a6190bf97413` |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | 78 | 9,882 | `d210cb4d2c38fc91f2e14e9e45cda99e6292bace5caea0758d17f4eed1e32763` |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | (this file) | (self) | (not self-referential; see manifest) |
| `10-R2-R3-REVISION-REPORT.md` | 56 | 7,942 | `079ce125215d417b923b1270fa356974a1a6eced5b7910a196ca37e63fc7f1ed` |
| `11-R2-R3-CASE-MAP.csv` | 140 | 26,767 | `1bef426a3243d9923c823cb55b8c413fb882abc058b848fcb0c15aa3346542d3` |

## 6. Status

**Batch C Execution Plan R3 CANDIDATE — not accepted, not a validation result. VAL-07–10 all NOT RUN. H-B04/H-C01/H-C02/H-B02 OPEN. GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-10-01 OPEN/review. H-06 NOT GRANTED. No tests/PoC/fault injection; no production code/schema/DB/config/dependency/environment change; no Batch D/E/F/P0.5-05.**
Await ChatGPT independent re-review; then Human decisions may follow. This candidate authorizes nothing.
