# 09 — Batch C R4 Candidate Revision and SHA-256 Integrity Report (2026-12-16)

**STATUS: R4 CANDIDATE PREPARED FOR CHATGPT REVIEW — NOT ACCEPTED / NOT AUTHORIZED / NOT RUN.**

This is the **R4 revision**, addressing only **R4-01: cross-identity access to an existing AcceptanceDecision**; R3 authentication-before-lookup and decidedAt rules are retained. **R0, R1, R2 and R3 are preserved untouched**; R4 is a new directory.

## 1. Baseline verification (accepted sources and R3 untouched)

- **main**: `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; **R4 review branch** `review-p0.5-04-g1-batch-c-execution-plan-r4-candidate-20261216` (from main base).
- **R3 preserved**: branch `review-p0.5-04-g1-batch-c-execution-plan-r3-candidate-20261216`, head `a6f01fd68ebec3ba0437635d313a80f6dae3e2a1`, 139 cases. R2 `aa93d5c4…` (131), R1 `391003fc…` (109), R0 `1de0b018…` unchanged.
- CANDIDATE-02 SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`, commit `3436660878d2d83a51ffd4f782e59aab17172b6f`; Human Acceptance Record `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`; G1 HDR `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`; decision-register `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef`.
- Batch B R3/validation/remediation mains `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413`; Human Acceptance commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; VAL-06 19/19 accepted remains prerequisite.
- Rechecked R3 `04` §3.2 (auth + principal match earlier; same-owner conflict) and `three check` ordering; identified that authenticated B with own decidedBy could receive `IDEMPOTENCY_CONFLICT` for A's existing decisionKey. No accepted decision changed; H-B04/H-C01/H-C02/H-B02 OPEN; H-06 NOT GRANTED.
- No modification of CANDIDATE-02, HDR, decision-register, Batch B archives, R0/R1/R2/R3 or main.

## 2. R4-01 changes

- Added **Decision ownership** check after decisionKey lookup, before fingerprint comparison/conflict. It compares existing decision's stored original `decidedBy` with authenticatedPrincipal.
- **Other authenticated principal with own decidedBy on existing A-owned decisionKey:** generic rejection, no AcceptanceDecision/AcceptedTaskResult/CandidateRejection content or references, **not IDEMPOTENCY_CONFLICT**, no write/state change. Ownership uses stored original decidedBy, not request claim.
- **Original owner:** same fingerprint → original decision+refs; different fingerprint → `IDEMPOTENCY_CONFLICT`; no record → unchanged R3 first-decision flow (H-B04 authz → mutable guards → atomic write).
- Five checks are distinct: Authentication → lookup → **Decision ownership** → **Idempotency** → first-only **Authorization** → **Mutable business guards** → atomic write. Auth-before-lookup and idempotency-before-mutable-guard remain.
- **Existence side-channel:** R4 does not claim elimination. A no-record path after authentication continues and may succeed/produce different observable outcome than other-owned generic rejection; timing/error-shape indistinguishability is not proven. Recorded **GAP-09-05 OPEN**; no new global read, no H-B04 expansion, no H-B02 change. Minimal follow-up: Human/ChatGPT accept residual or authorize a separate uniform non-disclosing visibility policy.
- **Cases:** R4 148 = R3 139 +9; V09 53. R3 all retained: 138 RETAINED_VERBATIM, 1 RETAINED_ADJUSTED (V09-31 adds original-owner precondition), 9 ADDED (V09-45..53). All 148 **NOT RUN**.

## 3. Required-content completeness

| Requirement | Where |
|---|---|
| R4 README | `00`; `10` |
| Complete R4 plan | `00`–`08` (02/03/05 R3/R2/R1 text retained; 04/06 revised; metadata updated) |
| Revised VAL-09 | `04` §3.2–3.4; V09-45..53 |
| Complete test matrix | `06` 148 cases; R4 new V09-45..53 |
| R3→R4 revision report | `10-R3-R4-REVISION-REPORT.md` |
| R3→R4 case map | `11-R3-R4-CASE-MAP.csv` (148 rows; 138 verbatim/1 adjusted/9 added) |
| Human decisions / risks / gaps | `07`; GAP-09-05 OPEN |
| Integrity report | this `09` |
| Publication manifest | `12-PUBLICATION-MANIFEST.csv` (00–11; after upload; not self-listed) |
| All cases expected/allowed/forbidden/evidence | `06` §§1–5; all NOT RUN |

## 4. Open items (unchanged; none decided by R4)

- H-B04, H-C01, H-C02, H-B02 **OPEN**; H-06 **NOT GRANTED**.
- GAP-07-02, GAP-09-02, GAP-10-01 unchanged OPEN/review; GAP-09-03, GAP-09-04 OPEN; **GAP-09-05 OPEN** (existence side-channel; no full-elimination claim).
- No accepted decisions changed; no execution/harness; no production/schema/DB/config/dependency/environment; no Batch D/E/F/P0.5-05; no PR/merge/tag. 148 cases NOT RUN.

## 5. File identity at this R4 candidate (pre-manifest)

| File | Lines | Bytes | SHA-256 |
|---|---:|---:|---|
| `00-README.md` | 75 | 8,283 | `1ffd463e458fa4d64eebabf0dfc0646b33cd45aa8a462488dbca6b4ba0a18ae1` |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | 116 | 15,133 | `4225caea4732dd439941c51da123ab5ef3129030fd3275c9c1a1dd6363612a44` |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | 136 | 19,934 | `dfea54400a9eacefac5c1697c9db20ad83016bac7fce238387e572ce87bf7024` |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | 68 | 9,435 | `349fda6ea86d2365701b777fab291aca0c33aab90e69bd85b7219ee74369ed5c` |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | 155 | 25,870 | `4fc8944f48778f14ecfe37fc3d8d72c8fe62b403b56f79844a3cb07486f622cd` |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | 86 | 13,051 | `45a72b10fa2cd2caf679c054c2179f751db22610de41045dd02541bf5b8f62ee` |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 253 | 51,565 | `c8de9d174abde5598ae98731ffaf5e60d6b734ff1c95f415a3d4346359ecb6a6` |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | 93 | 14,709 | `59a90ba043c2aca0ccd0182be2340e4e29f045a3c73e5d1d078cb951a9219554` |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | 79 | 10,228 | `3a2fedec774b7b0468bf3afb03b0ca7d79f9c07b18c8821e65e9a34f0314068f` |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | (this file) | (self) | (not self-referential; see manifest) |
| `10-R3-R4-REVISION-REPORT.md` | 48 | 6,987 | `4077889b6667591a637d9f9e88540855f0c91be00e0e374d02d2ceabba1d8e56` |
| `11-R3-R4-CASE-MAP.csv` | 149 | 28,605 | `edf85a48f6ccc1d30781eaed80dd2e7347571804fd221364c0a88cda3b8bca8f` |

## 6. Status

**Batch C Execution Plan R4 CANDIDATE — not accepted, not validation result. VAL-07–10 all NOT RUN. H-B04/H-C01/H-C02/H-B02 OPEN; GAP-07-02/GAP-09-02/GAP-09-03/GAP-09-04/GAP-09-05/GAP-10-01 OPEN/review; H-06 NOT GRANTED. No tests/PoC/fault injection; no production code/schema/DB/config/dependency/environment change; no Batch D/E/F/P0.5-05.**
Await ChatGPT independent review; then Human decisions may follow. This candidate authorizes nothing.
