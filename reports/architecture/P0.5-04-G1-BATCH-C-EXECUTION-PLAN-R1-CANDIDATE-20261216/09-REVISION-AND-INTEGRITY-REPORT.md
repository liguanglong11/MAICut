# 09 — Batch C R1 Candidate Revision and SHA-256 Integrity Report (2026-12-16)

**STATUS: R1 CANDIDATE PREPARED FOR CHATGPT REVIEW — NOT ACCEPTED / NOT AUTHORIZED / NOT RUN.**

This is the **R1 revision** of the Batch C execution plan, responding to ChatGPT's R1-01..R1-07 review requirements. R0 is a preserved historical candidate: branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`, head `1de0b01824f6adc03aa6f772da3a9202cf825349`, directory `reports/architecture/P0.5-04-G1-BATCH-C-EXECUTION-PLAN-R0-CANDIDATE-20261216/`. **R1 does not modify or overwrite any R0 file.** R0 remains as recorded in its own manifest; R0's original candidate is not a superseded-in-place document.

## 1. Baseline verification (accepted sources untouched)

- **main** at preparation: `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` (not modified); R1 review branch: `review-p0.5-04-g1-batch-c-execution-plan-r1-candidate-20261216` (created from main base).
- CANDIDATE-02 validation plan SHA-256 `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`, immutable commit `3436660878d2d83a51ffd4f782e59aab17172b6f`, 903 lines / 122,781 bytes.
- CANDIDATE-02 Human Acceptance Record SHA-256 `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293`; G1 HDR `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4`; decision register `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef`.
- Batch B R3/validation/remediation bases: main `d390d10effb2d920da16ea9ba4f3429fda037fad`, `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026`, `01ee4f236946d81d76e402fdeaed3d134a650413`; Batch B Human Acceptance Record commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` (2026-12-16).
- Rechecked directly: HDR D-07/D-08 wording; CANDIDATE-02 VAL-07..10 full cards; accepted Batch B R3 `AcceptedTaskResult` fields (no reason), `CandidateRejection` (`reason` optional), TaskAttempt lease shape and absence of requestId field; D-10 text and accepted batch model (no proof each Item is a ProductionTask). VAL-06 19/19 + Human accepted remains the prerequisite; VAL-01/02 BLOCKED and VAL-03 FAIL historical statuses unchanged.
- **R0 baseline intact:** R1 does not change CANDIDATE-02, HDR, decision-register, Batch B R3/archives/acceptance, A-R, or any R0 file; no main/PR/merge/tag change.

## 2. R1 revision scope

- New R1 directory and independent review branch. The R1 candidate includes revised `00`–`09`, new `10-R0-R1-REVISION-REPORT.md`, new `11-R0-R1-CASE-MAP.csv`, and `12-PUBLICATION-MANIFEST.csv` generated after upload. No old file overwritten.
- Seven review requirements disposition map (full details in `10`): R1-01 capability matrix/lookup outcomes (V07-19..28); R1-02 AttemptCallEvidence (V07-29..36); R1-03 AcceptanceDecision/required reason (V09-17..24); R1-04 H-B04 split ACCEPT/REJECT (V09-25..29); R1-05 V09-15 record immutability only/H-B02 OPEN; R1-06 fencing-token incremental domain + cross-Attempt cases (V08-19..24); R1-07 Batch container + 3 Items (V10-15..20; V10-01..14 vocabulary).
- **R1 matrix: 109 cases** — V07 36 (18 R0 +18 R1), V08 24 (18+6), V09 29 (16+13), V10 20 (14+6). All **NOT RUN**. R0 66 IDs all retained: 54 text-verbatim, 12 adjusted (V09-15 and 11 V10 rows); 43 added. See `11` complete ledger.
- Original VAL-07..10 pass criteria/quotes remain in `02`–`05` §1 (unchanged). No criterion deleted or relaxed; R1 additions are additional necessary cases/conditions.
- R1 adds **H-C01** (D-07 capability-combination lookup-result clarification) and **H-C02** (D-08 fencing-token increment-domain clarification). These are clarification requests, not D-07/D-08 amendments; no new dependency edges introduced.
- R1 keeps **H-B04 OPEN** with four separate questions: who ACCEPT; who REJECT; same group?; how recorded/revoked. **H-B02 remains OPEN**; V09-15 now tests record-level immutability only, not business revocation/replacement/re-accept. **H-06 Batch C is NOT GRANTED.**
- Design-review open items: GAP-09-01 (AcceptanceDecision/reason candidate), GAP-07-01 (AttemptCallEvidence candidate), GAP-10-01 (Batch container/Item model candidate). No production schema/model change is proposed/approved.

## 3. Required-content completeness crosswalk (R1)

| Requirement | Where covered |
|---|---|
| R1 complete plan files (4 VAL etc.) | 00–08; 10; 06 matrix 109 |
| R0→R1 revision report | `10-R0-R1-REVISION-REPORT.md` |
| Original criteria + R1 case map | `02`–`05` §1 (original verbatim); `10` §3; `11` 109-row ledger; `06` rollups |
| Human Decision Request(s) | `04` §2 H-B04 four questions; `02` §2.2 H-C01; `03` §2.1 H-C02; `07` §2 |
| Risks and unresolved issues | `07` §1–4; `09` §4; `10` §6 |
| Publication manifest | `12-PUBLICATION-MANIFEST.csv` (after upload; 00–11 rows; manifest not self-listed) |
| SHA-256 integrity report | this `09` (pre-manifest hash table below) + manifest; byte/line counts |
| 109 cases expected state/write/forbidden/evidence | `06` §§1–5, incl. V07-19..36, V08-19..24, V09-17..29, V10-15..20 |
| No execution / no production / gates | `00`/`01`/`08`/`09`/`10`/`07`; every case NOT RUN |

## 4. Open items (all remain; none is decided by this plan)

1. **H-B04 OPEN** — who ACCEPT / who REJECT / same group / record-revoke; no names/IDs; no inferred admin/owner/operator/developer/agent/shared-token authority.
2. **H-C01 OPEN** — D-07 provider capability combination/lookup response rules. Candidate fail-closed (no auto retry; no lookup → UNKNOWN/manual; idempotency alone does not permit retry); not a D-07 change.
3. **H-C02 OPEN** — D-08 fencing token increment domain. Candidate per-Task across Attempts; cross-Attempt V08-19..24 conditional pending answer; not a D-08 change.
4. **H-B02 OPEN** — business revocation/replacement/re-accept finality remains outside Batch C; only record immutability is tested; do not conclude business policy.
5. **GAP-09-01** — acceptance reason/audit could not be found in accepted model (CandidateRejection.reason optional; AcceptedTaskResult no reason). Candidate AcceptanceDecision. If unresolved without changing accepted model → BLOCKED, do not lower VAL-09.
6. **GAP-07-01** — no requestId/evidence field in accepted TaskAttempt. Candidate AttemptCallEvidence; if unresolved → no VAL-07 PASS on this criterion.
7. **GAP-10-01** — Batch container/Item model; alternative three-ProductionTask needs equivalence proof/review.
8. **H-06 Batch C execution authorization NOT GRANTED**; all 109 cases NOT RUN; no tests/PoC/harness created; no production code/schema/DB/config/dependency/environment touched; no Batch D/E/F/P0.5-05.

## 5. File identity at this R1 candidate (pre-manifest)

These SHA-256 values are over the final R1 document contents before publication. `09` cannot include its own hash; `12-PUBLICATION-MANIFEST.csv` will list all 00–11 plus their immutable commits and URLs (and does not list itself). `12` is generated after these hashes.

| File | Lines | Bytes | SHA-256 |
|---|---:|---:|---|
| `00-README.md` | 85 | 9,121 | `4ccf6198440c28d09e30ec3af60cd9a1599c39e700e4be3ac748d9617169e761` |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | 107 | 13,038 | `d14adc1aae31e59a5eecb4f2d6c010d1c03deb1f545c00f628685d25499649b7` |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | 117 | 15,266 | `d23c3b98fe493a5d29e85716d5b43dfea94e13b3576929ba3949315777b347d9` |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | 68 | 9,435 | `349fda6ea86d2365701b777fab291aca0c33aab90e69bd85b7219ee74369ed5c` |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | 89 | 11,494 | `5f6f030cf23bab5cbd1f0b97d69677de896accfe3a91fe32069e397ea980b830` |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | 69 | 8,946 | `7b4514812f4bf179ebccbea4b6bdbd79c6a492401050f1bf88e3864c734783f3` |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 194 | 35,902 | `457ce9562981aee21390b323751ffc57bae52f8ee4fce24e97f4e1926c8da5c4` |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | 76 | 10,502 | `4dd1c4edbed4b575584ecdb3eb1ad70ca5c33587ffb396fc58a189be942cea7e` |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | 71 | 8,597 | `e80685a88d99ea954cd908d747b1573ae0fd68168dda7083928571a6b39ec186` |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | (this file) | (self) | (not self-referential; see manifest) |
| `10-R0-R1-REVISION-REPORT.md` | 74 | 10,455 | `1122cf6b21a2b96fb98ee16a8cb96fd57a97c489ab78a6cda6e664e86db89326` |
| `11-R0-R1-CASE-MAP.csv` | 110 | 20,295 | `a40dedd9fbf449e2e20b70ebe4e5e35d0c2212fc8062be95c40407bce959b6c7` |

Local manifest and remote Contents API/anonymous Raw/local SHA-256 equality verification will be reported at delivery; PicGo SUCCESS alone is not proof.

## 6. Status

**Batch C Execution Plan R1 CANDIDATE — not accepted, not a validation result. VAL-07–10 all NOT RUN. H-B04/H-C01/H-C02/H-B02 OPEN. Batch C H-06 execution authorization NOT GRANTED. No tests/PoC/fault injection executed. No production code/config/database/dependency change. No Batch D/E/F/P0.5-05.**
Await ChatGPT independent re-review; then Human decisions may follow. This candidate authorizes nothing.
