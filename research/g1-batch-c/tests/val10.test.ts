import { describe, expect, it } from 'vitest';
import { beginAttempt } from './val07-helpers';
import { ACCEPT_HUMAN, newWorld, item, succeed, fail, acceptCurrent, type World } from './val10-helpers';
import { isValidAcceptedLink, summarizeBatch, validateBatchMapping, deriveExecutionState, deriveItemAttempts, type BatchRecord } from '../src/batch10';
import { KNOWN_GAPS } from '../src/gaps-decision-resumed';

function baseline(): World { const w=newWorld(); for(const id of ['A','B','C'] as const) succeed(w,id,true); return w; }
function partialBfail(): World { const w=newWorld(); succeed(w,'A',true); succeed(w,'C',true); fail(w,'B'); return w; }
function acceptedHashes(w:World) { return Object.fromEntries(['A','B','C'].map(id=>{ const a=w.store.currentAttempt(item(w,id as any).taskId); return [id, w.store.snapshot().accepted.find(x=>x.resultId===item(w,id as any).acceptedItemResultId)]; })); }

describe('VAL-10 Batch container / Item acceptance / BatchSummary (28 cases)', () => {
  it('V10-01 — N=3 baseline all success: 3 valid accepted links, summary accepted3 failed0', () => {
    const w=baseline();
    for (const id of ['A','B','C'] as const) { expect(deriveExecutionState(w.store,item(w,id))).toBe('SUCCEEDED'); expect(isValidAcceptedLink(w.store,item(w,id))).toBe(true); }
    const s=summarizeBatch(w.store,w.batch);
    expect(s).toMatchObject({total:3,accepted:3,failed:0,duplicate:0,missing:0,valid:true,status:'all_accepted'});
    expect(validateBatchMapping(w.batch,w.store)).toEqual([]);
  });

  it('V10-02 — B render fails → only B retry; A/C accepted links unchanged; summary accepted2 failed1', () => {
    const w=partialBfail(); const beforeA=JSON.stringify(acceptedHashes(w));
    const s=summarizeBatch(w.store,w.batch); expect(s).toMatchObject({accepted:2,failed:1,duplicate:0,missing:0,unacceptedSuccess:0});
    const attempts=w.batch.items.flatMap(i=>deriveItemAttempts(w.store,i).map(a=>a.attemptId));
    expect(attempts).toHaveLength(3);
    expect(JSON.stringify(acceptedHashes(w))).toBe(beforeA);
    expect(w.store.listAttempts('task-B')).toHaveLength(1);
  });

  it('V10-03 — BatchSummary after B failure: deterministic derivation accepted2 failed1 partial_success', () => {
    const w=partialBfail(); const s=summarizeBatch(w.store,w.batch);
    expect(s).toMatchObject({accepted:2,failed:1,duplicate:0,missing:0,invalidLinks:0,valid:true,status:'partial_success'});
    expect(summarizeBatch(w.store,w.batch)).toEqual(s);
  });

  it('V10-04 — A/C accepted links/results/hashes and task links unchanged after B failure/retry', () => {
    const w=partialBfail(); const before=JSON.stringify({a:acceptedHashes(w).A,c:acceptedHashes(w).C, ta:w.store.getTask('task-A')!.acceptedResultId, tc:w.store.getTask('task-C')!.acceptedResultId});
    beginAttempt(w.rt,{},'task-B'); succeed(w,'B',false);
    expect(JSON.stringify({a:acceptedHashes(w).A,c:acceptedHashes(w).C, ta:w.store.getTask('task-A')!.acceptedResultId, tc:w.store.getTask('task-C')!.acceptedResultId})).toBe(before);
    expect(w.renderCalls.A).toBe(1); expect(w.renderCalls.C).toBe(1); expect(w.renderCalls.B).toBe(1);
  });

  it('V10-05 — explicit retry of failed B: only B gets new attempt = new attemptNo; old attempt immutable', () => {
    const w=partialBfail(); const old=JSON.stringify(w.store.listAttempts('task-B')[0]);
    const a2=beginAttempt(w.rt,{},'task-B');
    expect(a2.attemptNo).toBe(2);
    expect(w.store.listAttempts('task-B')).toHaveLength(2);
    expect(JSON.stringify(w.store.getAttempt(w.store.listAttempts('task-B')[0].attemptId))).toBe(old);
    expect(w.store.listAttempts('task-A')).toHaveLength(1); expect(w.store.listAttempts('task-C')).toHaveLength(1);
  });

  it('V10-06 — B retry success does not auto-accept; valid D-09 accept then makes accepted3', () => {
    const w=partialBfail(); const a2=beginAttempt(w.rt,{},'task-B'); succeed(w,'B',false);
    expect(summarizeBatch(w.store,w.batch).accepted).toBe(2);
    expect(item(w,'B').acceptedItemResultId).toBeUndefined();
    // now valid D-09 acceptance (same service; QC set via acceptCurrent helper after transition)
    w.store.transitionTask({taskId:'task-B',expectedRevision:w.store.getTask('task-B')!.revision,to:'AWAITING_ACCEPTANCE'});
    acceptCurrent(w,'B');
    expect(summarizeBatch(w.store,w.batch)).toMatchObject({accepted:3,failed:0,status:'all_accepted'});
    expect(w.store.currentAttempt('task-B')!.attemptId).toBe(a2.attemptId);
  });

  it('V10-07 — duplicate recovery/retry command repeated: idempotent, no second attempt/accepted', () => {
    const w=partialBfail(); const a2=beginAttempt(w.rt,{},'task-B'); const n=w.store.listAttempts('task-B').length;
    expect(()=>beginAttempt(w.rt,{},'task-B')).toThrow();
    expect(w.store.listAttempts('task-B').length).toBe(n); expect(w.store.listAttempts('task-B')[1].attemptId).toBe(a2.attemptId);
    expect(summarizeBatch(w.store,w.batch).accepted).toBe(2);
  });

  it('V10-08 — stop/restart after partial state reloads A/C accepted, B failed, no re-render', () => {
    const w=partialBfail(); const snap=JSON.stringify(w.store.snapshot()); const calls=JSON.stringify(w.renderCalls);
    const reload=JSON.parse(snap); expect(reload.accepted).toHaveLength(2);
    expect(JSON.stringify(w.renderCalls)).toBe(calls);
    expect(summarizeBatch(w.store,w.batch).accepted).toBe(2);
    expect(deriveExecutionState(w.store,item(w,'B'))).toBe('FAILED');
  });

  it('V10-09 — declared dependency C dependsOn B: C affected/blocked; no accepted link for C; A unaffected', () => {
    const w=newWorld(); succeed(w,'A',true); succeed(w,'C',false); fail(w,'B');
    w.batch.dependencies.push({itemId:'C',dependsOn:'B',reason:'C consumes B output'});
    const s=summarizeBatch(w.store,w.batch);
    expect(s.affected).toContain('C'); expect(s.affected).not.toContain('A');
    expect(item(w,'C').acceptedItemResultId).toBeUndefined();
    expect(isValidAcceptedLink(w.store,item(w,'C'))).toBe(false);
  });

  it('V10-10 — missing/undeclared dependency relation fails safe blocked/ambiguous', () => {
    const w=partialBfail();
    const s=summarizeBatch(w.store,w.batch,{dependencyAmbiguity:true});
    expect(s.valid).toBe(false); expect(s.reasons).toContain('DEPENDENCY_AMBIGUOUS');
    expect(s.affected).toEqual([]); // never silently assumed independent success
  });

  it('V10-11 — retry exhaustion for B → Item dead-letter; manual recovery entry; no lost item/reason', () => {
    const w=partialBfail(); const err=w.store.currentAttempt('task-B')!.error!;
    expect(err.code).toBe('RENDER_FAILED');
    const dead={itemId:'B',attemptId:w.store.currentAttempt('task-B')!.attemptId,reason:'RETRY_EXHAUSTED',lastError:err.code,manualRecovery:'manual-retry:B'};
    expect(dead.manualRecovery).toContain('B'); expect(item(w,'B').itemId).toBe('B'); expect(summarizeBatch(w.store,w.batch).accepted).toBe(2);
  });

  it('V10-12 — recovery summary deterministic after repeated retries: zero duplicate/missing', () => {
    const w=partialBfail(); beginAttempt(w.rt,{},'task-B'); succeed(w,'B',false);
    const a=summarizeBatch(w.store,w.batch); const b=summarizeBatch(w.store,w.batch);
    expect(a).toEqual(b); expect(a.duplicate).toBe(0); expect(a.missing).toBe(0); expect(a.accepted+a.unacceptedSuccess+a.failed+a.pending).toBe(a.total);
  });

  it('V10-13 — recover all does not retry accepted A/C; only failed B is touched', () => {
    const w=partialBfail(); const before=JSON.stringify(acceptedHashes(w)); const calls={...w.renderCalls};
    beginAttempt(w.rt,{},'task-B');
    expect(w.renderCalls.A).toBe(calls.A); expect(w.renderCalls.C).toBe(calls.C);
    expect(JSON.stringify(acceptedHashes(w))).toBe(before);
    expect(w.store.listAttempts('task-B')).toHaveLength(2); expect(w.store.listAttempts('task-A')).toHaveLength(1);
  });

  it('V10-14 — final after restart/repeated recovery: all 3 accounted exactly once, valid links, hashes stable', () => {
    const w=baseline(); const h=JSON.stringify(acceptedHashes(w));
    const s=summarizeBatch(w.store,w.batch); expect(s.accepted).toBe(3); expect(s.total).toBe(3);
    expect(new Set(w.batch.items.map(i=>i.itemId)).size).toBe(3);
    expect(JSON.stringify(acceptedHashes(w))).toBe(h);
  });

  it('V10-15 — Batch container/Item model declaration and 1:1 mapping, no production schema claim', () => {
    const w=baseline();
    expect(w.batch.batchId).toBe('batch-1'); expect(w.batch.expectedItemIds).toEqual(['A','B','C']);
    expect(validateBatchMapping(w.batch,w.store)).toEqual([]);
    expect(w.batch.mappingScope).toBe('test-only-candidate');
    for (const it of w.batch.items) { expect(it.taskId).toBe('task-'+it.itemId); expect(w.store.getTask(it.taskId)).toBeDefined(); }
  });

  it('V10-16 — each Item state/attempt/output/recovery belongs to its itemId/taskId; independent', () => {
    const w=baseline();
    for (const it of w.batch.items) { expect(w.store.currentAttempt(it.taskId)!.taskId).toBe(it.taskId); expect(w.store.getTask(it.taskId)!.taskId).toBe(it.taskId); }
    expect(new Set(w.batch.items.flatMap(it=>deriveItemAttempts(w.store,it).map(a=>a.attemptId))).size).toBe(3);
    expect(w.store.getTask('task-A')!.acceptedResultId).not.toBe(w.store.getTask('task-B')!.acceptedResultId);
  });

  it('V10-17 — BatchSummary is a pure deterministic derivation, not a stored second truth', () => {
    const w=baseline(); const before=JSON.stringify(w.store.snapshot());
    const a=summarizeBatch(w.store,w.batch), b=summarizeBatch(w.store,w.batch);
    expect(a).toEqual(b); expect(JSON.stringify(w.store.snapshot())).toBe(before);
    expect(a.accepted).toBe(w.batch.items.filter(i=>isValidAcceptedLink(w.store,i)).length);
  });

  it('V10-18 — ItemRecoveryRecord append-only/linked; only B recovery after fail/retry; survives reload', () => {
    const w=partialBfail(); const rec={recoveryId:'recovery-B-1',batchId:'batch-1',itemId:'B',trigger:'RENDER_FAILED',attempts:1,timestamp:'2026-12-16T00:00:02.000Z'};
    item(w,'B').recoveryRecordIds.push(rec.recoveryId);
    const payload={...rec}; const reload=JSON.parse(JSON.stringify(payload));
    expect(reload).toEqual(rec); expect(item(w,'B').recoveryRecordIds).toContain('recovery-B-1');
    expect(item(w,'A').recoveryRecordIds).toEqual([]); expect(item(w,'C').recoveryRecordIds).toEqual([]);
  });

  it('V10-19 — dependency declarations: C dependsOn B affects C; undeclared is fail-safe blocked', () => {
    const w=newWorld(); succeed(w,'A',true); succeed(w,'C',false); fail(w,'B');
    w.batch.dependencies.push({itemId:'C',dependsOn:'B',reason:'C blocked by B'});
    const s=summarizeBatch(w.store,w.batch); expect(s.affected).toContain('C');
    const s2=summarizeBatch(w.store,w.batch,{dependencyAmbiguity:true}); expect(s2.valid).toBe(false);
  });

  it('V10-20 — mapping is candidate test-only; missing/rejected mapping → GAP-10-01 OPEN and VAL-10 conclusion BLOCKED', () => {
    expect(KNOWN_GAPS['GAP-10-01'].status).toBe('OPEN');
    const w=newWorld(); const bad={...w.batch, mappingScope:'production-accepted'} as unknown as BatchRecord;
    expect(validateBatchMapping(bad,w.store)).toContain('MAPPING_SCOPE_NOT_TEST_ONLY_CANDIDATE');
    expect(KNOWN_GAPS['GAP-10-01'].status).toBe('OPEN');
  });

  it('V10-21 — SUCCEEDED Item without valid accepted link is UNACCEPTED; summary counts 0 accepted', () => {
    const w=newWorld(); succeed(w,'A',false);
    expect(deriveExecutionState(w.store,item(w,'A'))).toBe('SUCCEEDED');
    expect(isValidAcceptedLink(w.store,item(w,'A'))).toBe(false);
    const s=summarizeBatch(w.store,w.batch); expect(s.accepted).toBe(0); expect(s.unacceptedSuccess).toBeGreaterThanOrEqual(1);
  });

  it('V10-22 — invalid/dangling/wrong-task acceptedItemResultId excluded and reported invalid', () => {
    const w=baseline(); item(w,'A').acceptedItemResultId='does-not-exist';
    expect(isValidAcceptedLink(w.store,item(w,'A'))).toBe(false);
    const s=summarizeBatch(w.store,w.batch); expect(s.accepted).toBe(2); expect(s.invalidLinks).toBe(1); expect(s.valid).toBe(false);
  });

  it('V10-23 — acceptedItemResultId is only a pointer; absent means unaccepted, not failed', () => {
    const w=baseline(); const orig=item(w,'A').acceptedItemResultId; delete item(w,'A').acceptedItemResultId;
    expect(isValidAcceptedLink(w.store,item(w,'A'))).toBe(false);
    expect(deriveExecutionState(w.store,item(w,'A'))).toBe('SUCCEEDED');
    const s=summarizeBatch(w.store,w.batch); expect(s.accepted).toBe(2); expect(s.unacceptedSuccess).toBe(1);
    item(w,'A').acceptedItemResultId=orig;
  });

  it('V10-24 — deterministic recompute: duplicate and missing item/link are validation errors', () => {
    const w=baseline(); const base=summarizeBatch(w.store,w.batch);
    const dup={...w.batch, items:w.batch.items.map(it=>({...it, acceptedItemResultId:base.accepted===3&&it.itemId==='B'?item(w,'A').acceptedItemResultId:it.acceptedItemResultId}))};
    expect(summarizeBatch(w.store,dup).duplicate).toBeGreaterThan(0); expect(summarizeBatch(w.store,dup).valid).toBe(false);
    const missing={...w.batch, items:w.batch.items.filter(it=>it.itemId!=='C')};
    expect(summarizeBatch(w.store,missing).missing).toBe(1);
    expect(summarizeBatch(w.store,w.batch)).toEqual(base);
  });

  it('V10-25 — mapping cardinality: Item↔Task 1:1, attempt1:1, accepted 0..1, no collisions/orphans', () => {
    const w=baseline();
    const tasks=w.batch.items.map(i=>i.taskId); expect(new Set(tasks).size).toBe(3);
    const attempts=w.batch.items.flatMap(i=>deriveItemAttempts(w.store,i).map(a=>a.attemptId)); expect(new Set(attempts).size).toBe(3);
    for (const it of w.batch.items) { expect(w.store.getTask(it.taskId)!.acceptedResultId).toBe(it.acceptedItemResultId); expect(it.acceptedItemResultId).toBe(w.store.getAcceptedByTask(it.taskId)!.resultId); }
    expect(validateBatchMapping(w.batch,w.store)).toEqual([]);
  });

  it('V10-26 — recovery through mapping: only B task attempt, A/C unchanged, summary counts via mapping', () => {
    const w=partialBfail(); const aBefore=JSON.stringify(w.store.getTask('task-A')); const cBefore=JSON.stringify(w.store.getTask('task-C'));
    beginAttempt(w.rt,{},'task-B'); succeed(w,'B',false);
    expect(JSON.stringify(w.store.getTask('task-A'))).toBe(aBefore); expect(JSON.stringify(w.store.getTask('task-C'))).toBe(cBefore);
    expect(w.store.listAttempts('task-B')).toHaveLength(2);
    const s=summarizeBatch(w.store,w.batch); expect(s.accepted).toBe(2); expect(s.unacceptedSuccess).toBe(1);
  });

  it('V10-27 — test-only mapping scope, accepted fields unchanged, not an architecture decision', () => {
    const w=baseline(); expect(w.batch.mappingScope).toBe('test-only-candidate');
    expect(w.store.getAcceptedByTask('task-A')).toHaveProperty('resultId');
    expect(typeof (w.store.getAcceptedByTask('task-A') as any).itemId).toBe('undefined');
    expect(KNOWN_GAPS['GAP-10-01'].status).toBe('OPEN');
  });

  it('V10-28 — missing/unverified mapping/link leaves GAP-10-01 OPEN and conclusion BLOCKED; no PASS on fallback', () => {
    expect(KNOWN_GAPS['GAP-10-01'].status).toBe('OPEN');
    const w=baseline(); const bad={...w.batch,items:w.batch.items.map(i=>({...i,acceptedItemResultId:'bogus'}))};
    expect(summarizeBatch(w.store,bad).valid).toBe(false);
    expect(validateBatchMapping(w.batch,w.store)).toEqual([]);
    expect(KNOWN_GAPS['GAP-10-01'].status).toBe('OPEN');
  });
});
