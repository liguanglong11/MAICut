import { InMemoryBusinessStore } from '../src/batch-b-store';
import type { ActorRef, InputRef } from '../src/batch-b-model';
import { AcceptanceService, AuthorityRegistry, authAs, qcHashFor, type AcceptanceRequest } from '../src/acceptance';
import { beginAttempt, freshRuntime, toSucceeded, type Runtime } from './val07-helpers';
import type { BatchItem, BatchRecord, ItemId } from '../src/batch10';

export const T0='2026-12-16T00:00:00.000Z'; export const T1='2026-12-16T00:00:01.000Z'; export const T2='2026-12-16T00:00:02.000Z';
export const ACCEPT_HUMAN:ActorRef={kind:'human',id:'batch-c10-accept-human'};
export const GRANTOR:ActorRef={kind:'human',id:'batch-c10-grantor'};
export const HASH10='a'.repeat(64);
export const INPUT10:InputRef={kind:'document_version',id:'doc10',version:1,sha256:HASH10};

export type World = {
  rt: Runtime; store: InMemoryBusinessStore; batch: BatchRecord; svc: AcceptanceService; reg: AuthorityRegistry;
  renderCalls: Record<ItemId, number>;
};

export function newWorld(batchId='batch-1'): World {
  const rt = freshRuntime('task-A');
  for (const id of ['B','C'] as const) rt.store.createTask({ taskId:`task-${id}`, goal:`batch C item ${id}`, inputRefs:[{...INPUT10,id:`doc10-${id}`}], createdBy:ACCEPT_HUMAN, priority:0, createdAt:T0, updatedAt:T0 });
  const items: BatchItem[] = [];
  for (const id of ['A','B','C'] as const) {
    beginAttempt(rt, {}, `task-${id}`);
    items.push({ itemId:id, taskId:`task-${id}`, kind:id==='C'?'document':'shot', recoveryRecordIds:[] });
  }
  const reg = new AuthorityRegistry(); reg.grant('ACCEPT', ACCEPT_HUMAN, GRANTOR, T0, 'accepted H-B04 policy; test fixture');
  const svc = new AcceptanceService(rt.store, reg, () => T2);
  return { rt, store:rt.store, batch:{batchId, expectedItemIds:['A','B','C'], items, dependencies:[], mappingScope:'test-only-candidate'}, svc, reg, renderCalls:{A:0,B:0,C:0} };
}
export function item(w:World,id:ItemId){ const x=w.batch.items.find(i=>i.itemId===id); if(!x) throw new Error('no item '+id); return x; }
export function acceptCurrent(w:World,id:ItemId): string {
  const it=item(w,id); const a=w.store.currentAttempt(it.taskId)!;
  if (a.status !== 'SUCCEEDED') throw new Error('not success '+id);
  const t=w.store.getTask(it.taskId)!;
  if (t.status === 'OPEN') w.store.transitionTask({taskId:it.taskId,expectedRevision:t.revision,to:'AWAITING_ACCEPTANCE'});
  const qcRef=`qc-10-${id}-${a.attemptNo}`; const qcHash=qcHashFor(qcRef);
  w.svc.setQc(a.attemptId,{status:'PASS',ref:qcRef,hash:qcHash});
  const req:AcceptanceRequest={taskId:it.taskId,attemptId:a.attemptId,decision:'ACCEPT',decidedBy:ACCEPT_HUMAN,decidedAt:T1,reason:'batch 10 test accept',qcRef,qcHash,outputRef:a.outputRef!,outputHash:a.outputRef!.sha256};
  const out=w.svc.decide(authAs(ACCEPT_HUMAN),req); if(out.kind!=='ACCEPTED') throw new Error('accept failed '+out.kind);
  it.acceptedItemResultId=out.acceptedResult.resultId; return out.acceptedResult.resultId;
}
export function succeed(w:World,id:ItemId,accept=false): string { const it=item(w,id); const a=w.store.currentAttempt(it.taskId)!; if(a.status==='PENDING'||a.status==='RUNNING'||a.status==='UNKNOWN') toSucceeded(w.rt,a.attemptId); w.renderCalls[id]++; if(accept){ w.store.transitionTask({taskId:it.taskId,expectedRevision:w.store.getTask(it.taskId)!.revision,to:'AWAITING_ACCEPTANCE'}); acceptCurrent(w,id); } return it.taskId; }
export function fail(w:World,id:ItemId, reason='RENDER_FAILED'): void { const it=item(w,id); const a=w.store.currentAttempt(it.taskId)!; if(a.status==='PENDING') w.store.transitionAttempt({attemptId:a.attemptId,expectedStatus:'PENDING',to:'RUNNING'}); if(a.status==='PENDING'||a.status==='RUNNING') w.store.transitionAttempt({attemptId:a.attemptId,expectedStatus:'RUNNING',to:'FAILED',patch:{error:{code:reason,message:'render failed',retryable:true,delivery:'not_sent'}}}); }
export function acceptAll(w:World,ids:ItemId[]): void { for(const id of ids) acceptCurrent(w,id); }
