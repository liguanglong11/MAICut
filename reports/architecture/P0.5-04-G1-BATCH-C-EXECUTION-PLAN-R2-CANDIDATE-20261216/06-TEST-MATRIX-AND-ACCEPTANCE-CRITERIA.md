# 06 — Batch C Test Matrix and Acceptance Criteria (R2 CANDIDATE)

**ALL 131 PROPOSED CASES ARE NOT RUN. No test/harness/PoC was created or executed; this is a candidate plan only.**

**R2 matrix:** retains all 109 R1 cases (which retained all 66 R0), adds 22 R2 cases. Counts: VAL-07 43 (18 R0 + 18 R1 + 7 R2), VAL-08 24 (18 R0 + 6 R1, unchanged), VAL-09 36 (16 R0 + 13 R1 + 7 R2), VAL-10 28 (14 R0 + 6 R1 + 8 R2). R2 additions: V07-37..43 (R2-01), V09-30..36 (R2-03), V10-21..28 (R2-02); V10-01..20 expected/forbidden/evidence updated. V09-15 R1 narrowing retained. Full R1→R2 case change ledger: `11-R1-R2-CASE-MAP.csv`; rationale: `10-R1-R2-REVISION-REPORT.md`.

## 1. How to read this matrix

Each row is a proposed future test with **expected state**, **allowed/expected writes**, **forbidden writes** and **reviewable evidence**. "Must not" is an assertion that fails the case if violated. Every result is `PASS`, `FAIL`, or `BLOCKED`; a missing/unrun required case is never PASS. Original CANDIDATE-02 criteria remain authoritative; this matrix adds detail only, not new/weakened requirements.

**Evidence class (do not upgrade):**

- **S** — sequential state-machine correctness (single-process deterministic guards/replay).
- **T** — transaction atomicity of the tested reference store via injected faults (precommit / after-first-write rollback).
- **R** — controlled interleaving/race using a test scheduler/barrier; **not** real multi-worker or DB-isolation proof.
- **P** — persistence/crash simulation by temp file-backed store reload or test-only process stop; **not** real database durability or real process-crash proof.
- **F** — lease/fencing stale-writer authority in the tested reference model; not production clock/lease correctness.
- **C** — contract/negative boundary (schema/validation/request classification; not real Provider behavior).

**Evidence shortcuts:** `snap` = before/after state snapshots, object counts, bytes and SHA-256; `outbox/queue log` = durable outbox rows and delivery log; `calls` = fake Provider/renderer call log with requestId/keys; `fault-trace` = injected point, exception, write order/rollback trace; `clock` = fake-clock timeline; `schema` = parse/validation result; `audit` = authorization/invalid-attempt decision record.

Count: **VAL-07 = 43**, **VAL-08 = 24**, **VAL-09 = 36**, **VAL-10 = 28**; **131 proposed cases** (R0 66 retained + R1 43 + R2 22; not an accepted CANDIDATE-02 count — original criteria are what must pass). CANDIDATE-02 said Batch C volume 2–4 person-days; detail is in `07`.

**R1/01–R1/07 changes:** new capability combinations & lookup outcomes (V07-19..28); AttemptCallEvidence (V07-29..36); cross-Attempt fencing domain pending H-C02 (V08-19..24); H-B04 action-specific ACCEPT/REJECT authority (V09-25..29) and AcceptanceDecision (V09-17..24); Batch container/Item model (V10-15..20). All original criteria still stand. H-C01/H-C02 and GAPs see 07.

**Common preconditions for all cases:** applicable accepted plan/HDR; VAL-06 PASS and Human accepted; H-06 Batch C authorization; for VAL-09 additionally H-B04 decision; appropriate strict predecessor PASS. If any precondition is absent → the case is BLOCKED, not attempted. Test only: synthetic data, temp `MAICUT_DATA`, no production Redis/DB/data, no real Provider/API key, no production code/schema/config/dependency change.

## 2. VAL-07 — Outbox / idempotency / requestId (V07-01..43)

`ID | Class | Scenario or injection | Expected state and allowed/expected writes | Forbidden writes | Reviewable evidence`

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V07-01 | T/S | Normal: begin PENDING attempt + persist outbox row in same reference-store transaction | Task/Attempt persisted; one attempt (attemptNo=1, PENDING); exactly one outbox row with `dedupeKey=taskId:attemptNo`; after relay one hint. Task revision increments once | no task/outbox partial pair; no accepted; no second attempt | snap; outbox/queue log; schema |
| V07-02 | P | Crash after business commit, before enqueue; reload temp store | Task/Attempt/outbox all present; recovery produces exactly one enqueue for the pending outbox row; no lost task | no lost task; no 0 or >1 enqueue; no accepted | snap before/after reload; outbox log; reload log |
| V07-03 | P | Queue cleared/lost after relay before worker | Outbox/business state survive; recovery re-emits a fresh hint for the same taskId:attemptNo; same one PENDING attempt | no lost task; no new attempt; no accepted | snap; queue clear + recovery log |
| V07-04 | S | Sequential duplicate delivery same `taskId:attemptNo` before claim | one attempt/one claim/one logical side effect; second delivery is idempotent no-op; counts unchanged | no second attempt; no second side effect | calls; snap; outbox log |
| V07-05 | S | Duplicate delivery when attempt SUCCEEDED and Task AWAITING_ACCEPTANCE | no re-execution/no provider call; no new attempt; route is acceptance, accepted=0 | no re-execute; no accepted from duplicate; no new attempt | snap; calls; Reconcile decision |
| V07-06 | S | Duplicate delivery after ACCEPTED | accepted preserved byte-identical; no re-execution; no new attempt | no accepted change/duplicate; no provider call | snap; accepted hash; calls |
| V07-07 | P | Worker received provider success but crashes before store write-back; reload | accepted remains 0; no success write-back is invented; retained requestId is used for lookup if supported; absent lookup stays UNKNOWN/manual; eventual accepted ≤1 only via D09 | no fake accepted; no duplicate accepted; no blind retry | snap; calls; requestId log; fault trace |
| V07-08 | P | Crash after attempt success write-back, before queue ACK; reload | attempt SUCCEEDED; Task AWAITING_ACCEPTANCE; redelivery does not re-execute; accepted=0 until D09 | no re-execution; no accepted before D09 | snap; calls; Reconcile decision |
| V07-09 | C | Provider timeout/maybe_sent with lookup supported | query with the same requestId; apply returned result; no second provider invocation; requestId preserved | no blind retry; no success without lookup result | calls; requestId log; outcome |
| V07-10 | C | Provider timeout with no lookup/idempotency support | Attempt goes to UNKNOWN/manual; no automatic retry; accepted=0; explicit manual path recorded | no success/failed assumption; no auto retry; no accepted | outcome; attempt state; snap; manual log |
| V07-11 | C | Timeout lookup returns not-found/ambiguous | explicit UNKNOWN/manual; not treated as success or retryable; no accepted | no silent success; no blind retry | lookup response; attempt state; snap |
| V07-12 | S/T | Same idempotency key with conflicting payload/context | explicit IDEMPOTENCY_CONFLICT; original attempt/outbox unchanged; no second side effect | no overwrite; no new attempt/outbox; no accepted | snap; conflict result; calls |
| V07-13 | C/S | Attempt key and per-call requestId are verifiable via test-only AttemptCallEvidence (R2-01) | D-07 derived attempt key taskId:attemptNo and every logical call requestId are queryable from append-only AttemptCallEvidence linked by taskId+attemptId+logicalCallId; no TaskAttempt requestId field is assumed; missing evidence fails | no accusation that TaskAttempt has a requestId field; no missing link/key; no side effect before rejection | schema result; evidence; snap; calls |
| V07-14 | C | Distinct logical calls; retry/lookup retains requestId | distinct new logical calls get distinct requestId; same lookup/retry keeps original; providerRef stays opaque/separate; never silently regenerate | no requestId re-generation on timeout/lookup; no collision | calls; requestId log |
| V07-15 | S | Repeat recovery/re-delivery after crash for same key | logical side effect at most 1 for the key; one attempt; no duplicate provider call | no duplicate effect/accepted; no second attempt | calls; snap; outbox log |
| V07-16 | T | Fault injection at pre-commit and after-first-write of business+outbox transaction | both or neither: precommit and after-first-write faults restore full snapshot; success path emits exactly one outbox row; later valid retry succeeds | no single-side write (business-only or outbox-only); no partial state | fault trace; snap before/after; outbox log |
| V07-17 | P | Repeated outbox relay sweeps and restarts | same one outbox key, no lost task; repeated sweeps do not create duplicate outbox rows/attempts; queue duplication handled idempotently | no lost outbox; no duplicate outbox/attempt; no accepted | outbox log; snap; reload log |
| V07-18 | S | Final cardinality all VAL-07 paths + D-09 boundary | accepted ≤1 across retry/recovery/timeout paths; accepted only after valid D-09 human acceptance; queue done alone accepted=0 | no accepted from UNKNOWN/timeout/duplicate; no >1 accepted | accepted count/snap; Reconcile; audit |

### R1 additions — V07-19..36 (R1-01 capability matrix / R1-02 AttemptCallEvidence)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V07-19 | C | Provider capabilities independently declared: lookupSupported and requestIdempotent boolean profiles (2×2) | four combinations separately testable; capability flags recorded; no inference of one from the other | no conflation; no undeclared capability; no retry permission from idempotency | capability table; schema; calls |
| V07-20 | C | Timeout: lookup=true, requestIdempotent=true | UNKNOWN until lookup; one lookup with original requestId before any retry; no automatic retry; follows result cases | no auto retry before lookup; no new requestId; no accepted | calls; requestId evidence; snap |
| V07-21 | C | Timeout: lookup=true, requestIdempotent=false | lookup allowed with original requestId; no automatic retry; no no-duplicate assumption; unresolved → manual | no idempotence inference; no new requestId; no accepted | calls; evidence; choice |
| V07-22 | C | Timeout: lookup=false, requestIdempotent=true | no lookup; UNKNOWN/manual; cannot infer retry from idempotency; original requestId retained; H-C01 pending | no query; no auto retry; no new requestId | capability record; outcome; snap |
| V07-23 | C | Timeout: lookup=false, requestIdempotent=false | lookup impossible; UNKNOWN/manual; no retry; requestId retained; no accepted | no query; no retry; no success | outcome; snap |
| V07-24 | S | Lookup returns found-success | reconcile to SUCCEEDED using returned evidence; no second provider invocation; no retry; accepted still 0 until D-09 | no re-execution; no automatic acceptance | lookup response; calls; snap |
| V07-25 | S | Lookup returns found-failure | definite FAILED recorded; no accepted; no automatic retry; explicit D-08 policy may consider a new attempt (H-C01 where relevant) | no auto retry; no accepted | lookup response; snap |
| V07-26 | S | Lookup returns in-progress | keep non-terminal UNKNOWN/hold, not success/failure; may query again with original requestId; no retry; no accepted | no invented state; no accepted | lookup; clock; snap |
| V07-27 | C | Lookup returns not-found | candidate fail-closed: UNKNOWN/manual; no success/failure inference; no auto retry; H-C01 pending | no no-side-effect assumption; no auto retry | lookup; result note |
| V07-28 | C | Lookup ambiguous/error | UNKNOWN/manual; no retry/accept; ambiguity recorded | no guessed outcome | result; snap |
| V07-29 | S/C | Repeated lookup uses original requestId | all lookup evidence has same logicalCallId + original requestId; no new id; no mixing with another call | no regenerated/mixed id | evidence; log |
| V07-30 | C/S | AttemptCallEvidence required fields | every logical call: taskId, attemptId, logicalCallId, capability, requestId, attemptIdempotencyKey, callStatus/reconciliation, providerRef-or-result, recordedAt/source; missing field rejected | no missing field; no anonymous call; no production TaskAttempt field added; attempt key is not a Provider call key | schema; evidence |
| V07-31 | S | One Attempt with multiple logical Provider calls | at least two distinct logicalCallIds with distinct requestIds; all share attempt-level attemptIdempotencyKey taskId:attemptNo; each linked to same attempt | no one-call assumption; no shared requestId; no lost call; no provider call-level shared-key inference | evidence; calls; snap |
| V07-32 | C | requestId uniqueness and new logical call | two logical calls never share requestId; explicit new logical call gets new requestId; lookup/retry keeps original | no reuse; no silent new id | evidence; calls |
| V07-33 | C/S | Lookup must reference original requestId evidence | query row matches original evidence requestId/logicalCallId; mismatched lookup rejected; no accepted | no new-id lookup; no success from wrong id | evidence; lookup; rejection |
| V07-34 | C/S | Timeout must not silently generate new requestId | every later lookup/reconciliation for the call keeps original; any new id is a separately declared new logical call only | no silent new requestId | evidence; calls |
| V07-35 | C/S | Evidence query/completeness | byAttempt returns complete ordered calls; byRequestId maps to one logicalCall; byLogicalCall returns chain; call count matches evidence count; missing evidence invalid | no missing/conflicting evidence; no PASS without audit | query result; counts; snap |
| V07-36 | S/T | Evidence append-only/source integrity | update/delete rejected; later lookup appends linked record (previousEvidenceId) with UTC+source; no rewriting | no edit/delete; no anonymous source | append trace; snap; hashes |

### R2 additions — V07-37..43 (R2-01 identity/key boundaries)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V07-37 | C/S | Six-layer identity map: attempt key, logicalCallId, Provider-call key (if any), requestId, same-call replay, new attempt/new call | record shows taskId:attemptNo as attempt-level key; distinct per-call logicalCallId/requestId; same-call lookup keeps ids; new Attempt/new call get new ids; no layer conflated | no conflation; no new production field/interface | identity map; evidence; snap |
| V07-38 | C | Multiple distinct logical calls must not share a Provider call-level idempotency key | each call has distinct logicalCallId/requestId; no shared attempt key used as Provider dedupe key; providerCallIdempotencyKey absent unless separately reviewed | no shared Provider call key; no Provider dedupe claim from taskId:attemptNo | capability log; evidence |
| V07-39 | S | New Attempt boundary after a retry | new attemptId/attemptNo and new attemptIdempotencyKey taskId:newAttemptNo; no reuse of old logicalCallIds/requestIds; old evidence stays linked to old attempt | no reuse of old identity as new Attempt | snapshot; retry log; evidence |
| V07-40 | S | New logical Provider call within the same Attempt | new logicalCallId + new requestId; old call unchanged; distinct call does not reuse old requestId; may share attempt-level key only | no requestId/logicalCallId reuse; no Provider shared-key assumption | evidence; calls |
| V07-41 | S/C | Same-call lookup / reconciliation / replay | retains original logicalCallId + requestId + attempt; appends evidence under same call; no new call, no new requestId, no new attempt | no new call; no id regeneration; no extra attempt | lookup log; evidence; attempt snapshot |
| V07-42 | C/S | V07-13 relation: no TaskAttempt requestId field; evidence via AttemptCallEvidence | taskId/attemptId plus each call's logicalCallId/requestId/attemptIdempotencyKey are queryable through test-only evidence; all calls linked; missing link fails; original “per-attempt key/requestId verifiable” retained | no TaskAttempt requestId claim; no missing evidence; no criterion lowering | schema; evidence; completeness |
| V07-43 | C | GAP-07-02: Provider call-level idempotency key is undefined by D-07 | no formal rule invented; not auto-derived from attempt key; a separately proposed key requires review; absent review no Provider dedupe safety claim | no invented provider key; no shared-key safety claim | design-gap record; review status |

**VAL-07 acceptance rollup:** all 43 (R0 18 + R1 18 + R2 7) PASS + all original VAL-07 pass criteria; any original fail trigger (duplicate accepted/side effect, lost task, timeout auto-retry, silent duplicate, unknown treated as success, missing key/requestId) = FAIL. **VAL-07 currently NOT RUN.** If H-06 absent or VAL-06 not accepted: BLOCKED.

## 3. VAL-08 — Lease / Fencing / Retry / Dead-letter (V08-01..24)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V08-01 | S/F | Initial lease grant on a claimed attempt | leaseOwner, leaseExpiresAt and positive fencingToken persisted; one current attempt; no second owner | no attempt without lease/owner; no accepted | snap; lease log; clock |
| V08-02 | F | Grant lease → expire → transfer to B | B owner/expiry set; fencingToken strictly increases; old owner no longer current; no reuse | no equal/lower token; no old lease still valid | lease snap; token history; clock |
| V08-03 | F | Valid, unexpired current lease holder writes result | success allowed once; attempt state/result written with owner+fence evidence; no duplicate accepted | no write by non-owner; no duplicate result | snap; lease log; clock |
| V08-04 | F | A lease expires; A then attempts write | 100% rejected; zero business state change; accepted unchanged; rejection auditable | no deadline tolerance permitting A; no state write | snap before/after; rejection log; clock |
| V08-05 | F | After expiry B takes over; B writes result | B has valid unexpired lease+higher token; B write succeeds once; A invalid | no B write with old token; no A success | lease/token log; snap; clock |
| V08-06 | F/C | Missing, equal, lower or invalid fencingToken write | all rejected; no state change; no accepted | no accept any invalid fence | snap; rejection log |
| V08-07 | F/C | Wrong lease owner or wrong attempt write | rejected; no state change | no owner/attempt mismatch write | snap; rejection log |
| V08-08 | R/F | Two workers simultaneously claim same attempt (controlled barrier) | exactly one owner acquired lease; loser rejected; one attempt | no both owners; no duplicate claim; no accepted | scheduler trace; lease snap; snap |
| V08-09 | R/F | Two workers attempt competing result write for same attempt | one valid writer succeeds; other rejected; accepted ≤1 only after D-09; no duplicate | no two successes/accepted | scheduler trace; snap; accepted count |
| V08-10 | P/F | Worker crash after claim → fake-clock lease expiry → B takeover → A resumes and writes | B owns valid higher fence; A's stale write rejected; one success max | no stale A write; no duplicate accepted; no lost task | clock/token trace; snap; fault trace |
| V08-11 | F | Boundary: before expiry valid; at `now == expiresAt` invalid | just-before lease write accepted; exactly-at-expiry rejected with no state change | no expired boundary accepted | clock; lease snap |
| V08-12 | T/F | Lease acquire/renew compare-and-set atomicity with pre-commit/after-first-write faults | fault leaves no partial owner/token/status; later valid acquire succeeds; one lease state | no half-written owner/token; no duplicate owner | fault trace; snap; token log |
| V08-13 | P/F | Token persistence across reload/restart | persisted fence counter never resets/reuses; old lower token after reload rejected | no reset/reuse; no stale write accepted | reload snap; token history |
| V08-14 | C | Retry classification transient vs permanent | timeout/network transient classified retryable with bounded policy; auth/invalid/permanent not retried; classification logged | no retry of permanent errors; no unbounded automatic retry | retry log; outcome classification |
| V08-15 | S | Retry cap + backoff using fake clock | retry attempts limited; backoff intervals observed; stop at cap; no immediate storm | no exceed cap; no zero-delay storm | clock timeline; retry counter log |
| V08-16 | S | Retry exhaustion → dead-letter | dead-letter retains error/reason/attempt context and manual retry entry; task not lost | no stuck/no-loss; no auto extra retry | dead-letter record; snap |
| V08-17 | S/F | Manual retry from dead-letter | new attempt with new attemptNo and valid new lease/token; old failed attempt immutable; no reuse | no reuse old attempt/token; no auto retry | snap; token/lease log; audit |
| V08-18 | S/F | Final: stale/invalid writes + queue done + D-09 gate | invalid writes produce no accepted; accepted only via valid D-09; ≤1 accepted; accepted record unchanged | no queue-done allowed; no stale-writer accepted; no duplicate | accepted count; audit; snap |

### R1 additions — V08-19..24 (R1-06 fencing increment domain; H-C02 pending)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V08-19 | F/C | Cross-Attempt baseline (H-C02 pending): new Attempt after retry gets higher token | candidate: new Attempt token strictly greater than all previously issued tokens for the Task; scope recorded; if H-C02 not confirmed → blocked, not PASS | no reset; no equal/lower new token | token history; domain declaration; clock |
| V08-20 | F/P | Old Attempt's Worker holds old token; new Attempt obtains higher token; old Worker resumes write | old token 100% rejected; zero state change; Task result/current accepted output not overwritten by old Worker | no old-token success; no overwrite; no duplicate accepted | token trace; snap; fault |
| V08-21 | F/S | Old token used against new Attempt or another Attempt | rejected by attempt-identity + current-owner checks; no state change | no token borrowing; no write by old identity | rejection log; snap |
| V08-22 | P/F | Token monotonic counter across retry and reload | persisted max never resets/reuses on retry/reload; new Attempt continues higher sequence | no reset/reuse; no stale write accepted | reload snapshot; token history |
| V08-23 | F/S | Token domain isolation / scope | per candidate per-Task sequences independent; token from another Task grants no authority; H-C02 scope recorded and enforced | no cross-task authority; no implicit global scope | domain record; rejection log |
| V08-24 | C | Fencing-domain declaration is mandatory | attempt records which domain rule applies; missing/ambiguous domain → case BLOCKED, no cross-Attempt PASS claim | no assumed domain; no D-08 rewrite | domain record; decision ref |

**VAL-08 acceptance rollup:** all 24 (R0 18 + R1 6) PASS and all original VAL-08 pass criteria including expired-old-worker writes 100% rejected/no state change; valid new owner only; one concurrent claim/success; takeover no duplicate; finite retry/backoff; dead-letter reason/manual retry. **NOT RUN.** VAL-07 not PASS → VAL-08 BLOCKED. R/P are simulation classes only, never real concurrency/DB proof.

## 4. VAL-09 — QC + Human Acceptance / Authority (V09-01..36)

**All V09 cases remain NOT RUN until H-B04 is decided by Human and H-06 is granted.** If H-B04 absent → VAL-09 NOT FULLY EXECUTABLE/BLOCKED; VAL-10 BLOCKED. GAP-09-01 (reason field) must be resolved per `04` §3 before PASS; no criterion is weakened.

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V09-01 | S | QC PASS, no human acceptance | accepted count 0; Task not ACCEPTED; qcStatus recorded only | no AcceptedTaskResult; no auto accept | snap; qc record; accepted count |
| V09-02 | S | QC FAIL, no acceptance (and attempted accept) | accepted 0; task not ACCEPTED; reason recorded; no accepted path | no accepted after QC FAIL; no bypass | snap; qc record |
| V09-03 | S | Queue done/worker success alone | accepted 0; no Task ACCEPTED; queue done never creates accepted | no accepted from queue/worker | snap; queue log; accepted count |
| V09-04 | S/H | Authorized named Human explicit acceptance after QC PASS/current SUCCEEDED/AWAITING | exactly one AcceptedTaskResult with taskId/attemptId/outputRef/hash/acceptedAt/acceptedBy/reason, task ACCEPTED/acceptedResultId; audit record | no second accepted; no missing fields; no implicit acceptance | snap; accepted hash; audit record |
| V09-05 | C/S | Untrusted/unlisted Human (including presumed owner/admin/operator) tries accept | rejected/denied; accepted 0; Task state unchanged; denial audit written | no acceptance by assumed role; no state change; no token-as-identity | denial audit; snap; actor log |
| V09-06 | C/S | Missing/ambiguous actor or missing reason | request rejected; accepted 0; state unchanged; no default actor | no accepted without actor/reason | validation result; snap |
| V09-07 | S | Authorized Human explicitly rejects SUCCEEDED candidate | accepted 0; CandidateRejection record with who/when/why; Task OPEN by the D-09 reject path | no accepted; no implicit retry; no success | snap; rejection record |
| V09-08 | S | After rejection, try accepting old candidate | accepted 0; old rejection remains; only explicit retry (new attempt) can create later acceptance path | no re-accept after rejection; no auto new attempt | snap; rejection/replay log |
| V09-09 | S | Duplicate acceptance of same decision | exactly one accepted record; duplicate returns existing/idempotent; no duplicate audit | no duplicate accepted; no state re-write | snap; accepted count; audit |
| V09-10 | R/S | Controlled simultaneous acceptance attempts | only one winner; accepted ≤1; other conflict no overwrite | no two accepted/overwrites | scheduler trace; snap; accepted count |
| V09-11 | S/C | Accept wrong task/attempt, non-current, non-SUCCEEDED, or wrong status | rejected; accepted 0; no state change | no orphan/incorrect accepted | snap; rejection log |
| V09-12 | C/S | Accepted hash != outputRef sha256; missing/invalid output/hash/qc | rejected at schema/boundary; accepted 0 | no accepted with bad hash/qc | schema result; snap |
| V09-13 | S/H | Audit completeness: who/when/why/links | acceptance/rejection decision record includes ActorRef, UTC time, reason, taskId, attemptId, resultId/output hash, QC ref/hash | no anonymous/untraceable decision | audit record; snap; hashes |
| V09-14 | T | Atomic accepted-record + Task ACCEPTED commit with precommit/after-first-write faults | fault leaves accepted absent, Task AWAITING at old revision; later valid accept succeeds once | no accepted-without-task; no task-without-accepted; no partial | fault trace; snap; accepted count |
| V09-15 | S/T | Accepted record-level immutability (H-B02 boundary) | AcceptedTaskResult record cannot be modified in place, overwritten or deleted; duplicate conflict/idempotent no duplicate record. **Do not test or judge whether business may ever revoke, replace or re-accept.** H-B02 remains OPEN | no in-place edit/delete/overwrite; no H-B02 business finality judgment | snapshot/hash; conflict result |
| V09-16 | S | No invalid path yields accepted; valid path ≤1; unauthorized attempts audited | QC/done/replay/unauthorized all accepted 0; only authorized human path yields exactly 1 when all conditions met; audit trace complete | no invalid-route accepted; no duplicate; no accepted omitted from audit | snapshot+schema+audit complete |

### R1 additions — V09-17..29 (R1-03 AcceptanceDecision/reason; R1-04 action-specific authority)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V09-17 | S/H | Authorized ACCEPT creates one AcceptanceDecision linked 1:1 to AcceptedTaskResult | record has decisionId/decisionKey/requestFingerprint/taskId/attemptId/decision=ACCEPT/decidedBy human/decidedAt UTC/non-empty reason/qcRef+qcHash/outputRef+outputHash/acceptedResultId; accepted fields agree exactly | no missing field; no second accepted; no second state truth | decision record; accepted snapshot; links |
| V09-18 | S/H | Authorized REJECT uses AcceptanceDecision referencing existing CandidateRejection | exactly one existing CandidateRejection remains canonical rejection effect; one decision links candidateRejectionId; no duplicate rejection; accepted 0; reason required | no second rejection; no accepted; no duplicated event | decision; CandidateRejection; snap |
| V09-19 | C/S | CandidateRejection.reason is optional in accepted schema, not required guarantee | absence of CandidateRejection.reason is schema-valid; AcceptanceDecision.reason non-empty is still required for audit; no criterion relies on optional field | no treating optional reason as mandatory or guaranteed; no acceptance | schema; decision; snapshot |
| V09-20 | S/T | AcceptanceDecision uniqueness/idempotency/conflict | at most one terminal decision per taskId:attemptId; same decision replay returns original; conflicting ACCEPT vs REJECT rejected no overwrite | no duplicate; no overwrite | decision log; conflict; snap |
| V09-21 | S | AcceptanceDecision append-only | update/delete of decision rejected; immutability; no replacement policy added | no in-place change/deletion | hashes; audit |
| V09-22 | C/S | QC reference/hash missing or mismatched | decision rejected; accepted 0; no accept on QC FAIL/missing QC | no accepted with bad QC link | QC record; rejection; snap |
| V09-23 | S | ACCEPT/REJECT reference exclusivity and no dual truth | ACCEPT has acceptedResultId and no candidateRejectionId; REJECT has candidateRejectionId and no acceptedResultId; no both | no both refs; no orphan accepted/rejection | decision schema; snap |
| V09-24 | C/S | Missing/inconsistent audit links (task/attempt/capability/output) rejected | no accepted; no unidentified decision; field consistency enforced | no anonymous/mismatched decision | schema; audit |
| V09-25 | C/S | ACCEPT allowlist does not grant REJECT (and reverse) | an accept-only named human is denied REJECT and rejected; no state change; audit; other direction likewise | no implicit same authority | authority record; rejection; snap |
| V09-26 | C/S | REJECT allowlist only → attempt ACCEPT by that actor | denied; no accepted; audit; accept list absent → VAL-09 acceptance cases blocked | no inferred accept authority | authority record; denial |
| V09-27 | S | Same named-Human group allowed only if Human explicitly says so | if Human declares separate lists, no merge; only explicit record makes one list serve both; candidate never assumes | no automatic merge/inheritance | H-B04 decision; authority map |
| V09-28 | S | Grant/revocation record | explicit Human grant includes action/actor/time/evidence; revocation effective for later actions; previous immutable records unchanged; no self-grant | no unilateral grant; no retroactive rewrite | grant/revocation record; snap |
| V09-29 | C/S | No implicit owner/admin/operator/developer/agent/shared-token permission | no authority record → denied; audit; access only via named Human allowlist decision; absent scope → blocked | no role/identity inference; no using token as actor | authority record; denial; audit |

### R2 additions — V09-30..36 (R2-03 AcceptanceDecision idempotency contract)

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V09-30 | S/T | Same decisionKey and same requestFingerprint replay | lookup by decisionKey happens before current state; same fingerprint returns original decision + linked acceptedResultId/candidateRejectionId; no new record/state/side effect | no new decision; no altered state; no duplicate accepted/rejection | decision log; snap; hashes |
| V09-31 | C | Same decisionKey, different requestFingerprint (any field including decision) | IDEMPOTENCY_CONFLICT; no write; existing decision unchanged | no overwrite; no second outcome | conflict result; evidence |
| V09-32 | S | Replay after Task/Attempt state or revision changed | exact same-fingerprint replay returns original even after state/revision change; no mutable-state guard before lookup; no new write | no new decision; no state change; no new side effect | decision log; state snapshot |
| V09-33 | C/S | ACCEPT vs REJECT use same decisionKey | shared namespace; only one terminal decision; opposite outcome = conflict; both never exist | no split per-action namespaces; no both accept/reject | decision ledger; conflict |
| V09-34 | C | Fingerprint canonicalization and field coverage | all specified fields (task/attempt/decision/actor/time/reason/qcRef/qcHash/outputRef/outputHash/version) in SHA-256; any change or missing field changes/breaks fingerprint; canonical JSON stable | no field omitted; no trimmed/ignored reason change; no ambiguous serialization | canonical bytes; hash; schema |
| V09-35 | R | Controlled simultaneous same-key AcceptanceDecision requests | one first write; exactly one decision record and linked accepted/rejected refs; other requests replay original or conflict; no duplicate record | no duplicate accepted/rejection/decision | scheduler trace; counts; snap |
| V09-36 | C | decisionKey/requestFingerprint missing or ambiguous | no idempotency PASS claim; GAP-09-02 remains open/BLOCKED if unresolved; no vague fallback key or fingerprint | no invented fallback; no claim of verified idempotency | gap record; schema rejection |

**VAL-09 acceptance rollup:** all 36 (R0 16 + R1 13 + R2 7) PASS, all original pass criteria incl. `acceptedBy` / `acceptedAt` / **reason** / complete audit; none of original fail triggers; Human design/process sign-off. **NOT RUN**; H-B04 open; GAP-09-01 requires review. No self-authorized acceptor role.

## 5. VAL-10 — Item-granularity recovery (V10-01..28)

**R2-02 vocabulary:** V10 uses the candidate **Batch container + three independent Items** and the R2 test-only mapping candidate in `05` §2.1: `Item 1:1 ProductionTask`, `ItemAttempt 1:1 TaskAttempt`, `acceptedItemResultId` → `AcceptedTaskResult.resultId` 0..1, `Batch 1:N Item`. `Item.executionState` is technical (no ACCEPTED execution state); `Item.acceptance` is derived only from a valid D-09 accepted result link. `BatchSummary` is derived from Item executionState + valid accepted links, never from SUCCEEDED alone. The mapping is review-pending; absence/rejection = GAP-10-01 and VAL-10 conclusion BLOCKED. All 14 R0 + 6 R1 cases retained with expected/forbidden/evidence updated; R2 adds 21..28.

| ID | Class | Scenario / injection | Expected state and expected writes | Forbidden writes | Evidence |
|---|---|---|---|---|---|
| V10-01 | S | N=3 baseline all success | one Batch container maps 1:1 to three ProductionTasks; each Item executionState SUCCEEDED and has a valid acceptedItemResultId linked to its unique AcceptedTaskResult (task/attempt/output/hash/QC match); BatchSummary accepted3 failed0 duplicate0 missing0 | no accepted from SUCCEEDED alone; no summary-as-truth; no unverified mapping | snap; links; renderer calls; summary |
| V10-02 | S/R | B render fails → only B retry command | B executionState FAILED and no valid accepted link; only B gets new TaskAttempt/ItemAttempt; A/C executionState SUCCEEDED and their valid accepted links unchanged; summary accepted2 failed1 | no full-batch rerun; no A/C attempt; no accepted-count from state only | calls; snap; mapping; retry log |
| V10-03 | S | BatchSummary after B failure | deterministic derivation from Item executionState + valid acceptance links: accepted2 failed1 duplicate0 missing0, status partial_success | no count from SUCCEEDED alone; no wrong/missing duplicate count; no second truth | summary derivation; snap |
| V10-04 | S/T | A/C accepted links/result after B failure/retry | A/C acceptedItemResultIds → same AcceptedTaskResults and output hashes unchanged; task accepted links unchanged; no re-accept/re-render | no rollback/rewrite of accepted; no re-render | accepted hashes; snap; calls |
| V10-05 | S | Explicit retry of failed B | only B's mapped Task gets new TaskAttempt = new ItemAttempt; old failed ItemAttempt/TaskAttempt immutable; attemptNo increments; B acceptance still absent | no old attempt reuse; no A/C retry; no implicit accepted | snap; attempt/mapping log; calls |
| V10-06 | S | B retry succeeds (then valid D-09 acceptance) | B executionState SUCCEEDED does not auto-accept; accepted remains2 until valid D-09 ACCEPT creates a valid AcceptedTaskResult/acceptance link for B; then summary accepted3 failed0, A/C unchanged | no auto accepted from success; no duplicate item; no A/C redo | summary; accepted link; snap; calls |
| V10-07 | S/T | Duplicate recovery/retry command repeated | idempotent: no second new ItemAttempt/TaskAttempt/accepted result for B; summary same; accepted links unchanged | no duplicate attempt/effect; no duplicate accepted | snap; recovery log |
| V10-08 | P | Stop/restart after partial state; reload temp store | A/C executionState and valid accepted links persist; B failed state persists; no restart-induced re-render; B recoverable | no lost local success/acceptance link; no automatic full batch rerun | reload log; snap; calls |
| V10-09 | S | Declared dependency: Item C depends on B's output | C flagged affected/blocked in Batch container; no valid accepted link for C and not silently success; A unaffected | no unlabelled dependency; no silent success/retry | dependency declaration; snap; summary |
| V10-10 | S | Missing/undeclared dependency relation | fail-safe: blocked/flagged; not assumed independent success; report ambiguity | no guessed dependency; no silent retry of possibly affected Item | ambiguity record; snap |
| V10-11 | S | Retry exhaustion for B → Item dead-letter | B executionState remains FAILED with reason/error context and manual recovery entry; no lost Item/reason; retry cap | no infinite retry; no lost Item/reason; no accepted | dead-letter record; retry log |
| V10-12 | S | Recovery summary after repeated retries/recovery | deterministic counts from executionState + valid acceptance links; 0 duplicate/0 missing; no double-count | no impossible counts; no duplicate Item; no state-as-acceptance | summary; snap |
| V10-13 | S | "recover all" tries accepted A/C | accepted Items are not retried/rolled back; only failed/allowed Items touched; their accepted links/hash preserved | no re-render/re-accept accepted; no blanket recovery | calls; snap; accepted hashes |
| V10-14 | S/P | Final after restart/repeated recovery | all 3 Items accounted exactly once; exact accepted links (3 only after valid D-09 acceptance); no duplicate/lost; hashes stable | no duplicate/lost Item; no accepted drift | final snap; summary; hashes; calls |
| V10-15 | C/S | R2 Batch container/Item model declaration and mapping | one Batch batchId, itemIds A/B/C; each Item maps 1:1 taskId to ProductionTask; ItemAttempt↔TaskAttempt 1:1; acceptedItemResultId↔AcceptedTaskResult 0..1; explicit map record; no production schema claim | no implicit Item=Task assumption; no production schema claim; no ambiguous map | model schema; mapping table; fixture |
| V10-16 | S | Independent Item ownership/state/attempt/output/recovery | each Item's state/attempt/output/recovery belongs to its itemId/taskId; A/B/C independently addressable; no cross-item state or shared attempt | no leaked/cross-owned state; no missing field | snap; mapping links |
| V10-17 | S | BatchSummary unique deterministic derivation | from Item.executionState + valid accepted result link: accepted = valid links only; failed/pending from executionState; duplicate/missing=0; recompute equals summary; no second truth | no summary-as-truth; no count from SUCCEEDED alone | summary; derivation; snap |
| V10-18 | S/P | ItemRecoveryRecord append-only and linked | after B fail/retry only B has recovery record(s): recoveryId,batchId,itemId,trigger/reason,attempts,timestamp; append-only; repeat no duplicate; survives reload | no cross-item/recovery duplication | recovery record; reload; snap |
| V10-19 | S | Item-level dependency declarations in Batch container | declared C dependsOn B → C affected; undeclared → fail-safe blocked; dependency by itemId and mapping not assumed; no silent success | no hidden dependency; no silent success/retry | dependency record; snap; summary |
| V10-20 | C | R2 mapping is candidate test-only, not accepted architecture | mapping declared 1:1/0..1 with validity rules; missing/rejected mapping → GAP-10-01 OPEN and VAL-10 conclusion BLOCKED; no production schema change | no silent equivalence; no default Item=ProductionTask; no accepted claim while GAP open | mapping declaration; review status |
| V10-21 | C/S | SUCCEEDED Item without valid accepted link | executionState SUCCEEDED but acceptance is UNACCEPTED; acceptedCount does not increment; summary does not count it; valid D-09 accepted result required | no accepted from technical success alone; no summary count from SUCCEEDED | snapshot; acceptance link absence; summary |
| V10-22 | C/S | Invalid acceptedItemResultId: dangling/wrong task/attempt/hash | not validAccepted; acceptedCount excludes; summary validation reports invalid; no silent accepted/rejection | no count; no accepted; no silent correction | link resolution; summary; rejection |
| V10-23 | S | acceptedItemResultId semantics | it is only a pointer equal to AcceptedTaskResult.resultId and mapped Task.acceptedResultId; set once only via valid D-09; absent means unaccepted, not failed | no state/enum role; no auto set from SUCCEEDED; no second accepted fact | link record; snapshot; D-09 ref |
| V10-24 | S | BatchSummary deterministic recompute (duplicate/missing/field changes) | same input yields same result; duplicate accepted links or missing Item/links reflected as validation error; summary cannot be independently incremented | no mutable counter; no ambiguous formula; no summary write authority | summary function output; evidence |
| V10-25 | C/S | Mapping cardinality: Item↔Task 1:1, ItemAttempt↔TaskAttempt 1:1, accepted 0..1, Batch 1:N Item | every Item has exactly one mapped task; every ItemAttempt equals one TaskAttempt; accepted result links only its task/attempt; no collision/orphan | no 1:many ambiguous item→task; no orphan task/attempt/result | mapping validation; identity table; counts |
| V10-26 | S | A/B/C recovery through mapping | B fail creates new TaskAttempt only on B mapped Task; A/C Task/Attempt and accepted links unchanged; summary counts via itemId→taskId mapping | no cross-task recovery; no change to A/C accepted; no lost B | mapping; attempt log; summary |
| V10-27 | C | Test-only mapping scope | mapping changes only test harness semantics, no production Batch/Item schema; accepted object fields unchanged; review required; clearly not architecture decision | no production schema change; no claim added to D-06/D-10; no H-B02 change | mapping note; reviewed boundary |
| V10-28 | C | Missing/unaccepted mapping / unverifiable links | GAP-10-01 remains OPEN; do not claim VAL-10 PASS; affected complete validation conclusion BLOCKED; do not lower D-10 criterion | no fallback assumption; no PASS via unverified mapping | GAP record; gate log |

**VAL-10 acceptance rollup:** all 28 (R0 14 + R1 6 + R2 8) PASS, all original N=3 pass criteria (A/C calls unchanged, only B retry, accepted hashes same, restart preserves local success, partial_summary exact 2 accepted/1 failed/0 duplicate/0 missing, failed item retry/dead-letter with manual entry). **NOT RUN.** Must wait for VAL-08 and VAL-09 PASS; else BLOCKED. P/R are simulation classes only; mapping review-pending.

## 6. Global acceptance and failure computation

- **ALL 131 cases are currently NOT RUN.** No PASS is claimed by this document. A plan/checklist or a simulated future run cannot be reinterpreted as a result.
- VAL-07 is PASS only if all 43 V07 cases pass (18 R0 + 18 R1 + 7 R2) and all original VAL-07 pass criteria hold, with no VAL-07 fail trigger. Same definition for VAL-08 (24), VAL-09 (36), VAL-10 (28).
- A **FAIL** for one VAL is posted as FAIL with evidence; do not repair by changing criteria/decisions. Any prerequisite FAIL/BLOCKED makes every dependent VAL BLOCKED. Do not infer PASS from partial or unrun cases.
- **BLOCKED** applies when a prerequisite/authorization/H-B04 is missing or a required environment/evidence is unavailable; BLOCKED is not PASS and not FAIL (unless original criterion was actually violated).
- **STOP immediately** on any condition that touches production data, real Provider/key, no authorization, changed baseline, hidden unrecorded write, evidence invalid/ambiguous, or a requirement contradiction not resolved by review.
- **No `PASS` under a higher evidence class:** S/R/P/T/F/C only support the claim labeled in the matrix. Never claim true DB durability, crash recovery or concurrent safety from these isolated tests.
- Original pass criteria are protected: if this matrix seems to conflict with CANDIDATE-02, the original wins and the conflict is recorded for review rather than resolved by narrowing.
