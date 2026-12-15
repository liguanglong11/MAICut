# 09 — R0 → R1 Revision Report for Batch B Execution Plan (R1 CANDIDATE)

> Carried forward from the R1 candidate into this R2 package. The original R1 directory still has the report as 08; in R2 it is renumbered 09 to make room for the new `08-R1-R2-REVISION-REPORT.md`. Its content is the R1 revision record (not changed to R2).

**STATUS: R1 CANDIDATE PREPARED — NOT APPROVED / NOT AUTHORIZED / NOT EXECUTED**

| Item | Value |
|---|---|
| Revision date | 2026-12-16（Asia/Shanghai） |
| R0 source (unchanged) | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R0-CANDIDATE-20261216/` — 8 files, original SHA-256s verified unchanged |
| R1 target (this candidate) | `reports/architecture/P0.5-04-G1-BATCH-B-EXECUTION-PLAN-R1-CANDIDATE-20261216/` — this report is the 9th file |
| Current baseline | CANDIDATE-02 `1f6fa3…b12a`; HDR `0309e8…fcfb4`; decision-register `18afd1…facef`; unchanged |
| Validation state | **VAL-05 / VAL-06 / VAL-14 remain NOT RUN; VAL-01/02 remain BLOCKED; VAL-03 remains FAIL** |

This report explains **what changed from R0 and why**. It does not itself approve R1, change any accepted validation criterion/decision, execute a validation, or authorize Batch B. R0 is preserved untouched; R1 is a new candidate for ChatGPT review.

## 1. R1 requested revisions — summary and rationale

### R1-01 — Correct queue recovery logic (highest priority)

- **R0 problem:** the R0 Reconcile contract said `read business store (Task/Attempt non-terminal), emit missing DeliveryHints`, and V05-POC-01 expected both OPEN+pending and awaiting-acceptance to “regain dispatch hints”. That could imply blanket re-enqueue of every non-terminal task, including a `SUCCEEDED` candidate waiting for acceptance.
- **R1 change:** replace the broad text with an explicit **Task+Attempt state-combination table** and pure `Reconcile()` decision contract in `04` §1.3. Only `OPEN` + current `PENDING` attempt returns a `DISPATCH_HINT` for the same `(taskId, attemptNo)`.
  - `OPEN` + `SUCCEEDED` → `AWAITING_ACCEPTANCE` route, no re-execution;
  - `AWAITING_ACCEPTANCE` + `SUCCEEDED` → acceptance flow, no hint/re-execution;
  - `ACCEPTED` → `ALREADY_ACCEPTED`, record preserved, never re-executed;
  - `UNKNOWN` → `MANUAL_RECONCILIATION`, no new hint and no auto-conversion to retryable;
  - `FAILED` (and CANCELED) → `RETRY_POLICY_REQUIRED`; only an explicit retry policy may create `attemptNo+1`, never reuse the old attempt; no hint by default.
  - No attempt / RUNNING / other inconsistent combinations → no hint; invalid combos → `INCONSISTENT`.
- **Also changed:** `05` V05-POC-01 is rewritten to the matrix; V05-POC-05 is limited to the OPEN+PENDING case; new **V05-POC-10** (positive recovery), **V05-POC-11** (no blanket requeue negative matrix), **V05-POC-12** (FAILED retry/new attempt vs UNKNOWN manual) are added. `02` VAL-05 methods/pass interpretation refer to this contract. `04` states `Reconcile()` does not mutate state, does not inspect queue, queue loss does not lose business records, and not all non-terminal tasks may be re-enqueued.
- **Rationale:** directly answers the highest-priority review issue and makes the previously ambiguous acceptance state safe from accidental re-execution.
- **Status:** candidate design/test proposal. `Reconcile()` is not implemented; no tests run. **No CANDIDATE-02 pass criterion is weakened.**

### R1-02 — Narrow the concurrency-test boundary

- **R0 problem:** V05-POC-03 mentioned “same delivery hint delivered twice/simultaneously” and could be read as proving concurrent-worker correctness.
- **R1 change:** V05-POC-03 is now explicitly **sequential, data-level duplicate** in one controlled process. It tests the `(taskId, attemptNo)` uniqueness, no duplicate Task/Attempt from duplicate requests, and data/contract-level idempotency only. `05` §1.1 lists explicitly **not tested in Batch B**: multi-worker concurrent claim, lease/fencing-token correctness, stale-worker write rejection, full exactly-once. `02`, `03`, `04`, `06`, `07` repeat the boundary. VAL-06 rows note this is schema/repository uniqueness, not concurrent claim proof.
- **Rationale:** prevent a false “exactly-once proven” claim and preserve VAL-07/VAL-08 ownership.
- **Status:** candidate test-plan change; no acceptance criterion removed. **Batch B does not prove those excluded properties.**

### R1-03 — Converge the H-B01 state vocabulary

- **R0 problem:** R0 recommended a five-state TaskStatus including `EXPIRED`, although no concrete expiry policy or distinct workflow justified it.
- **R1 change:** recommend four-state ProductionTask: **`OPEN | AWAITING_ACCEPTANCE | ACCEPTED | CANCELED`**; TaskAttempt remains `PENDING | RUNNING | SUCCEEDED | FAILED | CANCELED | UNKNOWN` (R1 `06` §1 H-B01, `03` §2). Each state is explained:
  - `OPEN`: task exists/not awaiting acceptance; does not by itself mean dispatch is due;
  - `AWAITING_ACCEPTANCE`: successful candidate awaits D-09 QC+Human acceptance; no dispatch/re-execution;
  - `ACCEPTED`: exactly one AcceptedTaskResult exists (record-immutability rule; see R1-04);
  - `CANCELED`: authorized termination before acceptance;
  - **`EXPIRED` is explicitly removed as a TaskStatus** — a time condition/lifecycle attribute only; optional `deadlineAt` is a derived guard, not a stored state; no automatic timer/transition in Batch B;
  - **`UNKNOWN` remains Attempt-only** (manual hold), not a TaskStatus.
- **Rationale:** no unnecessary state; the same behavioral guard can be expressed through a deadline attribute + explicit policy without expanding the lifecycle. R0's five-state/`expiredAt` references in `03`, `05`, `06`, `07` were removed/updated.
- **HDR check:** D-05/D-06 do not mandate an `EXPIRED` enum; D-08 lease expiry is not a task state; D-09 gate remains. The four-state set is **still a candidate recommendation pending Human H-B01** — it is not marked approved. No new gate is created.
- **Status:** candidate recommendation for the existing Human design review; **not approved**.

### R1-04 — Separate record immutability from business finality (H-B02 revised)

- **R0 problem:** H-B02 recommended “accept finality: no revoke/replace/supersede” and could be read as deriving business finality from record immutability.
- **R1 change:** `06` H-B02 separates:
  1. **record immutability (candidate data rule):** once created, AcceptedTaskResult is immutable in place; unique per task/attempt; no field edits/deletion in this candidate.
  2. **business finality (not decided here):** whether an accepted decision may later be revoked/deprecated/replaced; R1 does not derive “no” from (1). No revoke/replace/supersession transition/schema is in Batch B. `ACCEPTED` has no outgoing transition **in the candidate state machine**, which is a modeled scope limitation — not a claim of eternal irrevocability.
- **Rationale:** keep VAL-06 able to verify record data integrity without making a governance decision; the revocation/replacement question is outside Batch B scope and requires a later explicit Human/D-09 decision.
- **HDR check:** D-06/D-09 unchanged. No new architecture direction; no acceptance workflow implementation.
- **Status:** H-B02 no longer a current blocker; it is a deferred business-governance question. `05` V06-13/17 and `07` reflect this.

### R1-05 — Adjust H-B03 Provider migration exception

- **R0 problem:** H-B03 asserted a “fully enumerated” exception but gave a short inline list, without per-module call path, precise scope/expiry, or named migration responsibility.
- **R1 change:** `06` H-B03 now contains a complete table of current call sites: **10 direct modules (8 src + 2 scripts)** plus the specialized `LipSyncProvider` path; columns show module, capability, entry→call path, direct-vs-specialised-wrapped disposition. `src/ai/lipsync.ts` is distinguished as a narrow lipsync interface (not the D-14 five-capability interface), `src/server/system.ts` is a credential-presence check with no model call. Six local `apiKey()` wrappers + `videoretalkApiKey()` are recorded.
  - Candidate exception scope: the listed 10 direct modules plus the specialized lipsync path; no new files/new calls/new endpoints.
  - Candidate expiry: **2027-01-15 23:59 Asia/Shanghai** (earlier if revoked/completed); no auto-renewal.
  - Migration responsibility: Human must name a **migration owner** in the grant; owner must record a migration plan/status by expiry; missing owner/plan means exception lapses.
  - It remains an exception, not completion; no new AI SDK/LiteLLM/gateway; Node remains 20.19.5; D-14 direction unchanged; no production code in this task.
- **Rationale:** make acceptance bounded/auditable and prevent “exception = migration complete” or indefinite bypass.
- **Status:** H-B03 is a current Human decision request. **No migration performed.**

### R1-06 — Adjust H-B04 acceptance-authority scope

- **R0 problem:** H-B04 presented designating authorized acceptor roles as a current Human decision for Batch B.
- **R1 change:** **VAL-06 validates `acceptedBy` presence, `ActorRef` type/shape, reference relations and data constraints only**, using synthetic actor IDs. Which team roles may formally accept is moved to **VAL-09/D-09**. `06` H-B04 no longer blocks Batch B; `05`/`07`/`03` references updated. It must not be claimed that VAL-09 acceptance authority is already determined.
- **Rationale:** D-09 says authority is designated before acceptance execution; VAL-06 schema validation does not need the real role list. This avoids an unapproved extra gate.
- **D-09:** unchanged. A VAL-06 PASS does **not** say who may accept.

## 2. Other consistency changes (not new scope)

| Item | R1 action |
|---|---|
| Batch B preconditions | Reaffirmed the CANDIDATE-02 gates only: accepted plan/HDR, **A-R completed or Human waiver**, **H-06 Batch B authorization**, and for VAL-06 the existing **VAL-05 design sign-off/waiver**. R1 adds no new blocking gate. H-B01/H-B03 are the existing Human design-review questions; H-B02/H-B04 are not current blockers. ChatGPT review is the requested review step, not an approval gate. |
| Historical statuses | Retained exactly: **VAL-01 BLOCKED, VAL-02 BLOCKED, VAL-03 FAIL**; Batch A historical VAL-01 FAIL/VAL-02 BLOCKED remain. No rejudgment. |
| Effort | R1 clarifies **base 1.0–2.0 person-days** (matches CANDIDATE-02's rough 1–2) **plus explicit 0.5 review/rework buffer = 1.5–2.5 planning envelope**. Buffer labelled as review/rework, not additional validation/implementation; not a commitment. |
| VAL-05/06/14 completeness | Rechecked all three objectives, methods, deliverables and pass/fail criteria from CANDIDATE-02 are retained; R1 only clarifies interpretation/boundaries and adds 3 VAL-05 test cases (49 → 52 total). No criterion deleted/weakened. |
| D-05/D-06/D-14/D-09 | R1 remains aligned: business store truth; task/attempt/accepted responsibilities; Node/no gateway/no SDK; accepted only via D-09 gate. No D-06/D-09 duty changed. |
| Cross-reference/state consistency | All `04` references to `05` cases were checked; all `H-B0x` refs now classify correctly (H-B01/H-B03 current; H-B02/H-B04 not current blockers); `EXPIRED` appears only as removed/rejected/explained, not in TaskStatus. `V05-POC-01..09` stale refs removed/expanded. No new `PASS`; all states remain NOT RUN. |

## 3. R0 → R1 difference summary

Line-level stats (Python SequenceMatcher, to indicate scale not exact git diff):

| R1 document | R0 lines → R1 lines | added/deleted lines | Main change |
|---|---:|---:|---|
| 00-README.md | 43 → 50 | +12 / −5 | R1 banner, R0 preserved statement, revision-report link, R1 focus |
| 01-EXECUTION-PLAN.md | 105 → 108 | +11 / −8 | status preservation, no-extra-gate, H-B numbering, effort split, concurrency boundary |
| 02-EXECUTION-CARDS-VAL-05-06-14.md | 130 → 131 | +12 / −11 | Reconcile interpretation/method, no-concurrency proof, four-state/H-B04 corrections |
| 03-DOMAIN-MODEL-AND-RELATIONSHIPS.md | 250 → 252 | +28 / −26 | omit EXPIRED status, four-state explanation, immutability vs finality, concurrency boundary |
| 04-INTERFACE-CONTRACTS.md | 197 → 239 | +57 / −15 | R1 Reconcile decision matrix and combination table (largest substantive addition) |
| 05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md | 113 → 129 | +29 / −13 | V05-POC-01/03 rewrite, new POC-10..12, explicit not-tested, VAL-06 edits, 52 cases |
| 06-HUMAN-DECISIONS-RISKS-EFFORT.md | 102 → 150 | +99 / −51 | H-B01..B04 rewrite, full H-B03 call-site table, scope/expiry/owner, effort split |
| 07-CANDIDATE-02-CONSISTENCY-CHECK.md | 72 → 84 | +27 / −15 | R1 alignment, D-09 row, status checks, no-extra-gate, verdict |
| 09-R0-R1-REVISION-REPORT.md | new → 1 file | new | This revision report (carried as 09 in R2 package) |

**R0 unchanged:** all eight R0 files retained and verified against their published SHA-256s; no R0 file was edited. R1 is a copy-and-revise candidate in a new directory. No candidate change was made to `HDR`, decision-register, CANDIDATE-02, any validation/history report, code/config/dependency, or network/Tailscale state.

### R1 file identification (after this report exists)

| R1 file | SHA-256 |
|---|---|
| `00-README.md` | `04c4e3ff5ec7317fb934cd764cfd4df89b15c094eafa3c9984273398b848f409` |
| `01-EXECUTION-PLAN.md` | `d118f13958c455a8c35d7181971795d17759a9f9af7d368bc974777b88d0fdac` |
| `02-EXECUTION-CARDS-VAL-05-06-14.md` | `1c7cbbb1e8cf48827c829c9e052b69bcee454d747644207906385dc3fb8d723c` |
| `03-DOMAIN-MODEL-AND-RELATIONSHIPS.md` | `30b284d389ae60591dbcf5ba724e0e0088300efd1454aac745210e83f4ec1859` |
| `04-INTERFACE-CONTRACTS.md` | `17722dd8b4b869d3a591bea57be5efcfcbe74c7625b5df1bfc37f70b6de45aab` |
| `05-TEST-SCENARIOS-AND-ACCEPTANCE-MATRIX.md` | `21df43c3132ff317537d0526cf940f09bc15e61294de208f344222e5015bb55a` |
| `06-HUMAN-DECISIONS-RISKS-EFFORT.md` | `fdd6db0b1e2dab8bf95fb0396a92a05dbc20e20f593bd17a9d39ef5db5d9635c` |
| `07-CANDIDATE-02-CONSISTENCY-CHECK.md` | `3c7374bfdf7f4ff59faeb31bf1de49d94912422b4f5c28fa15b5114413f8bf08` |

This report itself is a new R1 file; its hash is reported in the delivery/commit verification, not self-referentially in this table.

## 4. Candidate suggestion vs approved constraint

| Approved constraint (unchanged) | Candidate suggestion (review required) |
|---|---|
| CANDIDATE-02 VAL-05/06/14 purpose, method, pass/fail criteria; HDR D-05/D-06/D-14/D-09 | R1 Reconcile decision table, 4-state vocabulary recommendation (incl. removing EXPIRED), candidate field names, interface shapes, error taxonomy, test IDs/expectations |
| D-05: business store is sole truth; queue done ≠ Accepted | Proposed Reconcile semantics detail, per-state combinations, test matrix |
| D-06: three-object responsibility and required concepts | Proposed enum sets/extra fields (schemaVersion, revision, resultId, deadlineAt); exact normalization |
| D-14: Node 20.19.5; own provider interface; DashScope first phase; no AI SDK/gateway | Provider method names, request/response types, context/usage/error fields, fake behavior |
| D-09: accepted only from QC + Human acceptance | Who has accepting authority is **deferred to VAL-09/D-09**; not decided here |
| Human acceptance/H-06 not granted; preconditions as approved | Candidate scope/expiry/migration owner of H-B03; recommendation only |

**No approved constraint was rewritten by R1.** Candidate status is not approval; all VAL-05/06/14 remain **NOT RUN**.

## 5. What users should review first

1. `04` §1.3 Reconcile state-combination table + `05` V05-POC-01/10–12: is the recovery rule exact and complete?
2. R1-02 boundary: do V05-POC-03 / V06-04/09 still overclaim concurrency? (R1 says no: sequential data-level only; multi-worker/lease/fencing/exactly-once excluded for VAL-07/08.)
3. `06` H-B01 (4-state recommendation, EXPIRED removal) and H-B02 (record immutability vs business finality).
4. `06` H-B03 complete call-site list, scope, expiry 2027-01-15, migration owner, exception ≠ migration complete.
5. `06` H-B04 deferral: VAL-06 field validation vs VAL-09 authority.
6. Precondition audit: only existing accepted gates; no new blocker added; historical statuses preserved; effort split 1.0–2.0 base + 0.5 buffer = 1.5–2.5; criteria still complete.

## 6. Validation and execution status

**No validation was executed. This revision task wrote only candidate documentation.** VAL-05/VAL-06/VAL-14 remain **NOT RUN**. VAL-01/02 BLOCKED and VAL-03 FAIL are preserved. No production code/schema/config/database/dependency changes; no test-only prototype created; no real Provider/API key; no production data/Redis; no Tailscale/Funnel/Serve/NAS; no Batch C/D/E/F or P0.5-05 started. R1 is ready only for ChatGPT review; Human decides whether to accept R1 and whether to grant a separate Batch B execution authorization.
