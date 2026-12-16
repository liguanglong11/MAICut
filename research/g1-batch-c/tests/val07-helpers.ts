import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { InMemoryBusinessStore } from '../src/batch-b-store';
import type { AcceptedTaskResult, ActorRef, ArtifactRef, InputRef, TaskAttempt, ProductionTask } from '../src/batch-b-model';
import { AttemptOutboxService, OutboxLedger, type OutboxSnapshot } from '../src/outbox';
import { AttemptCallEvidenceStore } from '../src/evidence';
import { FakeProvider } from '../src/fake-provider';

export const T0 = '2026-12-16T00:00:00.000Z';
export const T1 = '2026-12-16T00:00:01.000Z';
export const T2 = '2026-12-16T00:00:02.000Z';
export const H1: ActorRef = { kind: 'human', id: 'batch-c-test-human-1' };
export const H2: ActorRef = { kind: 'human', id: 'batch-c-test-human-2' };
export const HASH = 'a'.repeat(64);
export const INPUT_REF: InputRef = { kind: 'document_version', id: 'doc-batch-c-1', version: 1, sha256: HASH };
export const OUTPUT: ArtifactRef = {
  artifactId: 'artifact-batch-c-1',
  uri: 'artifact://batch-c/1',
  sha256: HASH,
  bytes: 1234,
  mime: 'video/mp4',
};
export const WHY = 'synthetic batch-c test task';

export type Runtime = {
  store: InMemoryBusinessStore;
  outbox: OutboxLedger;
  evidence: AttemptCallEvidenceStore;
  provider: FakeProvider;
  now: () => string;
};
export type RuntimeSnapshot = { business: ReturnType<InMemoryBusinessStore['snapshot']>; outbox: OutboxSnapshot; evidence: ReturnType<AttemptCallEvidenceStore['snapshot']> };

export function freshRuntime(taskId = 'task-1'): Runtime {
  const now = () => T0;
  const store = new InMemoryBusinessStore(undefined, now);
  store.createTask({
    taskId,
    goal: WHY,
    inputRefs: [INPUT_REF],
    createdBy: H1,
    priority: 1,
    createdAt: T0,
    updatedAt: T0,
  });
  return { store, outbox: new OutboxLedger(now), evidence: new AttemptCallEvidenceStore(), provider: new FakeProvider(), now };
}

export function beginAttempt(rt: Runtime, hooks: { beforeCommit?: () => void; afterFirstWrite?: (a: TaskAttempt) => void } = {}, taskId = 'task-1'): TaskAttempt {
  const svc = new AttemptOutboxService(rt.store, rt.outbox, rt.now);
  try {
    return svc.beginAttemptWithOutbox(taskId, hooks);
  } finally {
    rt.store = svc.store;
    rt.outbox = svc.outbox;
  }
}

export function toRunning(rt: Runtime, attemptId: string): TaskAttempt {
  const a = rt.store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') {
    rt.store.transitionAttempt({ attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-batch-c-1' } });
  }
  return rt.store.getAttempt(attemptId)!;
}

export function toSucceeded(rt: Runtime, attemptId: string): TaskAttempt {
  let a = rt.store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') a = toRunning(rt, attemptId);
  if (a.status === 'RUNNING') {
    rt.store.transitionAttempt({ attemptId, expectedStatus: 'RUNNING', to: 'SUCCEEDED', patch: { outputRef: OUTPUT, workerId: 'worker-batch-c-1' } });
  }
  return rt.store.getAttempt(attemptId)!;
}

export function taskToAwaiting(rt: Runtime, taskId = 'task-1'): ProductionTask {
  const t = rt.store.getTask(taskId)!;
  if (t.status === 'OPEN') {
    rt.store.transitionTask({ taskId, expectedRevision: t.revision, to: 'AWAITING_ACCEPTANCE' });
  }
  return rt.store.getTask(taskId)!;
}

export function makeAwaiting(rt: Runtime, taskId = 'task-1'): { attempt: TaskAttempt; task: ProductionTask } {
  const a = rt.store.currentAttempt(taskId)!;
  if (a.status !== 'SUCCEEDED') toSucceeded(rt, a.attemptId);
  return { attempt: rt.store.getAttempt(a.attemptId)!, task: taskToAwaiting(rt, taskId) };
}

export function acceptedFixture(rt: Runtime, taskId = 'task-1', resultId = 'result-batch-c-1'): AcceptedTaskResult {
  const task = rt.store.getTask(taskId)!;
  const attempt = rt.store.currentAttempt(taskId)!;
  return rt.store.appendAcceptedResult({
    schemaVersion: 1,
    resultId,
    taskId,
    attemptId: attempt.attemptId,
    outputRef: attempt.outputRef ?? OUTPUT,
    hash: (attempt.outputRef ?? OUTPUT).sha256,
    acceptedAt: T1,
    acceptedBy: H1,
    qc: { status: 'PASS' },
  }).result;
}

export function acceptanceCount(rt: Runtime): number {
  return rt.store.snapshot().accepted.length;
}

export function snapshotRuntime(rt: Runtime): RuntimeSnapshot {
  return { business: rt.store.snapshot(), outbox: rt.outbox.snapshot(), evidence: rt.evidence.snapshot() };
}

export function reloadRuntime(rt: Runtime, snapshot: RuntimeSnapshot): Runtime {
  return {
    store: new InMemoryBusinessStore(snapshot.business, rt.now),
    outbox: OutboxLedger.fromSnapshot(snapshot.outbox, rt.now),
    evidence: AttemptCallEvidenceStore.fromSnapshot(snapshot.evidence),
    provider: rt.provider,
    now: rt.now,
  };
}

/** Simulated crash: write the reference store snapshot to a temp MAICUT_DATA file, then read it back. */
export function persistAndReload(rt: Runtime, label: string): Runtime {
  const dir = process.env.MAICUT_DATA;
  if (!dir) throw new Error('MAICUT_DATA must point at a fresh temporary directory');
  const file = join(dir, `${label}-${randomUUID()}.json`);
  writeFileSync(file, JSON.stringify(snapshotRuntime(rt)));
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as RuntimeSnapshot;
  return reloadRuntime(rt, parsed);
}

export function deliveryCount(attempt: TaskAttempt): string {
  return `${attempt.taskId}:${attempt.attemptNo}`;
}

export function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

export function toUnknown(rt: Runtime, attemptId: string): TaskAttempt {
  let a = rt.store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') a = toRunning(rt, attemptId);
  if (a.status === 'RUNNING') rt.store.transitionAttempt({ attemptId, expectedStatus: 'RUNNING', to: 'UNKNOWN' });
  return rt.store.getAttempt(attemptId)!;
}

export function toFailed(rt: Runtime, attemptId: string): TaskAttempt {
  let a = rt.store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') a = toRunning(rt, attemptId);
  if (a.status === 'RUNNING') {
    rt.store.transitionAttempt({
      attemptId,
      expectedStatus: 'RUNNING',
      to: 'FAILED',
      patch: { error: { code: 'SYNTHETIC_FAILURE', message: 'synthetic failure', retryable: true, delivery: 'not_sent' } },
    });
  }
  return rt.store.getAttempt(attemptId)!;
}

export function snapshotString(rt: Runtime): string {
  return JSON.stringify(snapshotRuntime(rt));
}
