# 09 — Batch C R0 Candidate Revision and Integrity Report (2026-12-16)

**STATUS: R0 CANDIDATE PREPARED FOR CHATGPT REVIEW — NOT ACCEPTED / NOT AUTHORIZED / NOT RUN.**
This is the first candidate revision of the Batch C execution plan (R0). No prior Batch C candidate exists; nothing in this package is an execution result.

## 1. Baseline verification

All identities below were checked directly against the accepted baseline files/content; the accepted requirement text for VAL-07..10 and D-07..D-10 was read (CANDIDATE-02 §3/§4, its §5 cards at lines ~397–479; HDR D-07..D-10 at lines ~319–381; decision-register rows; Batch B R3 and acceptance records).

| Baseline | SHA-256 / identity |
|---|---|
| G1 R0 final revised Validation Plan CANDIDATE-02 | `1f6fa3e24884a247f29efe4de316b58df1747e8d195ba8e81af16d917db8b12a`; commit `3436660878d2d83a51ffd4f782e59aab17172b6f`; 903 lines / 122,781 bytes |
| CANDIDATE-02 Human Acceptance Record | `15b51b67b290c48729c4b7a700ff9fc6660ca1a9570c8af5afb7aabc0f2c4293` |
| G1 HDR | `0309e8dbf9011b2d08e2a787c87468dcc6a937d5cde00b0d5c84eb3a585fcfb4` |
| decision-register | `18afd103fb1e70225860e1413fcda7770de6579c930995ca122ddfe2e4ffacef` |
| Batch B R3 execution plan (`00-README.md`) | `1e2b8914cc3fe5589f5c26ff2a5cc6f8bc4849797757d07a14a6ee2952a261b0`; main `d390d10effb2d920da16ea9ba4f3429fda037fad` |
| Batch B validation archive (`00-README.md`) | `c86673ababe95f6c79af28791805b3b9661dd102315746613e99eeff0f636b6a`; main `9d3846c54816eb0fe7459dc6ad04a0d1a9ef0026` |
| Batch B Review Remediation report | `55d51986b4348e65b8428f3eb740a630b2d44bbc4eb76b2bcef8ad1ed30acfe7`; main `01ee4f236946d81d76e402fdeaed3d134a650413` |
| Batch B Human Acceptance Record | commit `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5`; accepted 2026-12-16 |
| existing main at preparation | `fc2f7c1f0514a36df7db0c9c96b8cbaeebe8def5` (not modified) |
| review branch for this candidate | `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216`, pointer created at `fc2f7c1f…` before upload |

Baseline statuses retained: VAL-01 BLOCKED, VAL-02 BLOCKED, VAL-03 FAIL; VAL-04/VAL-21 historical results unchanged. VAL-06 is accepted PASS (19/19, Batch B acceptance) and remains the prerequisite for VAL-07 and VAL-09. Nothing in this candidate changes CANDIDATE-02, HDR, decision-register, Batch B R3/archives, Batch A/A-R or any accepted Human decision.

## 2. Revision scope and actions

- Revision: **R0 initial Batch C candidate**; no earlier Batch C revision/waiver exists. This candidate creates **10 new documents only**, under a new directory. No previous file overwritten; no production code/schema/DB/config/dependency/environment modified; no tests/PoC/harness run.
- Branch: independent GitHub review branch `review-p0.5-04-g1-batch-c-execution-plan-r0-candidate-20261216` (created from main `fc2f7c1f…`). **Main is unchanged.** This candidate is not accepted and not an authorization.
- Candidate does not assume any waiver for dependencies or for H-B04; no such waiver exists.

## 3. Required content completeness crosswalk

| Required content | Where covered |
|---|---|
| 1. Batch C overall goal and boundaries | `00`; `01` §1,§6–8; `08` |
| 2. Original requirements and itemized acceptance criteria for four VAL | `02`–`05` §1, §5; `06` rollup |
| 3. Scenarios, positive/negative, fault-injection matrix | `06` §§1–5 (66 cases, 18/18/16/14); `02`–`05` §3 |
| 4. Outbox persistence, queue loss, duplicate delivery, idempotency conflicts, request timeout/reconciliation | `02` (§2–3); `06` §2 V07-01..18 |
| 5. Lease expiry, worker crash, old-worker recovery, fencing invalidation, stale writes | `03` (§2–3); `06` §3 V08-01..18 |
| 6. QC fail, Human reject, duplicate acceptance, unauthorized acceptance, consistency | `04` (§2–5); `06` §4 V09-01..16 |
| 7. Single failure, partial success, local retry, duplicate recovery, accepted result protection | `05` (§2–3); `06` §5 V10-01..14 |
| 8. Expected state, expected writes, forbidden writes, reviewable evidence per test | `06` every row (expected/forbidden/evidence columns) |
| 9. Test isolation, environment, data, tools, commands, versions | `01` §8; `06` §1; `08` §4 |
| 10. Case IDs, proposed count, estimated effort, dependencies | `06` §1 (66 total); `07` §5; `01` §4; each plan's case map |
| 11. Failure judgment, stop conditions, evidence retention, review process | `02`–`05` §5; `06` §6; `08` §5–6 |
| 12. Human decision / execution authorization / future implementation authorization distinction | `07` §1–3; `08` §1; `04` §2–3 |

## 4. Open issues recorded, not silently decided

1. **H-B04 OPEN — Human acceptance authority (roles/named persons) is unresolved.** Request in `04` §2 and `07` §2; no person/role is authorized by this plan. VAL-09 cannot fully execute until Human records a decision; VAL-10 is blocked behind VAL-09. H-B04 is the only new Human decision requested here.
2. **GAP-09-01 — accepted `AcceptedTaskResult` schema lacks a dedicated acceptance “reason” field / separate acceptance-decision record**, while CANDIDATE-02 VAL-09 requires “理由齐全” and audit why. Recorded in `04` §3 / `07` §3, with a candidate test-only `AcceptanceDecision` review proposal. This is a design gap for review, not a weakening of the requirement and not an approved schema change.
3. **GAP-07-01 — accepted Batch B `TaskAttempt` has no persisted requestId/provider-call evidence field**, while VAL-07 requires per-attempt idempotency key and requestId verifiable. The idempotency key is derived `taskId:attemptNo`; requestId evidence needs a candidate test-only record review (`AttemptCallEvidence` or equivalent). Recorded in `02` §5 and `07` risk register. If unresolved, VAL-07 cannot claim PASS; do not drop the criterion.
4. **Boundary caution — no requirement is changed:** all original CANDIDATE-02 pass/fail requirements are retained. If a reviewer finds an actual contradiction in the source requirements, it must be reported and escalated; this candidate does not resolve it by weakening.

H-B02 (business revocation/replacement finality) remains outside Batch C; no decision is requested or implied. H-06 Batch C execution authorization is **not granted**. No new gate beyond the accepted CANDIDATE-02/H-06/H-B04 prerequisites was introduced.

## 5. File identity at this R0 candidate (pre-manifest)

The following hashes were computed over the final document contents before publication. `09` cannot self-hash; the publication manifest (separate file) will list all files including this one.

| File | Lines | Bytes | SHA-256 |
|---|---:|---:|---|
| `00-README.md` | 68 | 6,152 | `f078d59d41b5ff91d228a2881570e32716dfa275778e675de1725afc9897c495` |
| `01-EXECUTION-SCOPE-AND-PREREQUISITES.md` | 103 | 10,873 | `9e4b049b70b428dc79a64414f5b02c6c7f995c6cc21f99b96ce3483195368c84` |
| `02-VAL-07-OUTBOX-IDEMPOTENCY-PLAN.md` | 68 | 9,497 | `8f569da51ffa0c4d70937b402cf806cf3e7b45ad781a15503da68d9b9236943c` |
| `03-VAL-08-LEASE-FENCING-PLAN.md` | 57 | 7,482 | `36b2a751cce58be3edfdbe9a4cc8eb1301f45e447f663b8d1246535c8611f1c7` |
| `04-VAL-09-ACCEPTANCE-AUTHORITY-PLAN.md` | 67 | 9,413 | `71719e577298439206da0847d6ef85eb01b0635e44f4f9b349891b65906935ac` |
| `05-VAL-10-ITEM-RECOVERY-PLAN.md` | 52 | 6,773 | `87fdd65de980da302548f7cd61be073641311e8b701f19797817d42d4a02442b` |
| `06-TEST-MATRIX-AND-ACCEPTANCE-CRITERIA.md` | 130 | 22,383 | `fcd62b8ad75a22233ed7cea99ea7d27534e604abbce0f062f2c9040b45c8d861` |
| `07-HUMAN-DECISIONS-RISKS-AND-EFFORT.md` | 76 | 8,334 | `fbe702d9b76d5ebd8646df2c8f055683615c4f671de2154c1e180092a0ee2bfc` |
| `08-RESTRICTIONS-AND-EXECUTION-GATES.md` | 67 | 7,405 | `8982133baed37b496e8da6da580bea6d7eb38bc0d22893f8941b44d40e838203` |
| `09-REVISION-AND-INTEGRITY-REPORT.md` | (this file) | (self) | (not self-referential; see manifest) |

These hashes identify the pre-publication candidate body. The external manifest lists all 10 documents plus itself and commit identifiers after publication. Local manifest verification and remote Contents API/anonymous Raw/local SHA-256 equality checks are reported at delivery; PicGo SUCCESS alone is not accepted as proof.

## 6. Status

**Batch C Execution Plan: R0 CANDIDATE — not accepted, not a validation result. VAL-07–10: all NOT RUN. H-B04: pending Human decision. Batch C: H-06 execution authorization not granted. No tests/PoC/fault injection executed. No production code/config/database/dependency change. No Batch D/E/F/P0.5-05 started.**

Stop here for ChatGPT independent review; then Human decisions (H-B04 and separate H-06 authorization) may follow. This candidate does not authorize them.
