import { expect } from 'vitest';
import {
  AcceptedTaskResultSchema,
  ProductionTaskSchema,
  TaskAttemptSchema,
  type AcceptedTaskResult,
  type ActorRef,
  type ArtifactRef,
  type AttemptError,
  type CandidateRejection,
  type InputRef,
  type ProductionTask,
  type TaskAttempt,
} from '../src/model';
import { InMemoryBusinessStore, StoreError, type CreateTaskInput } from '../src/store';

export const T0 = '2026-12-16T00:00:00.000Z';
export const T1 = '2026-12-16T00:00:01.000Z';
export const T2 = '2026-12-16T00:00:02.000Z';
export const HASH_A = 'a'.repeat(64);
export const HASH_B = 'b'.repeat(64);
export const HUMAN: ActorRef = { kind: 'human', id: 'human-reviewer-1' };
export const HUMAN_2: ActorRef = { kind: 'human', id: 'human-reviewer-2' };
export const WORKER_ACTOR: ActorRef = { kind: 'role', id: 'worker' };

export const INPUT_REF: InputRef = { kind: 'document_version', id: 'doc-1', version: 1, sha256: HASH_A };

export function artifact(seed: 'a' | 'b' | 'c' = 'a', artifactId = `artifact-${seed}`): ArtifactRef {
  const sha = seed === 'b' ? HASH_B : seed === 'c' ? 'c'.repeat(64) : HASH_A;
  return { artifactId, uri: `artifact://g1-batch-b/${artifactId}`, sha256: sha, bytes: 1234, mime: 'video/mp4' };
}

export function taskInput(taskId = 'task_1', overrides: Partial<CreateTaskInput> = {}): CreateTaskInput {
  return {
    taskId,
    goal: 'synthetic Batch B task',
    inputRefs: [INPUT_REF],
    createdBy: HUMAN,
    priority: 1,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

export function validTask(taskId = 'task_1', overrides: Partial<ProductionTask> = {}): ProductionTask {
  return ProductionTaskSchema.parse({
    schemaVersion: 1,
    taskId,
    goal: 'synthetic Batch B task',
    inputRefs: [INPUT_REF],
    status: 'OPEN',
    createdBy: HUMAN,
    priority: 1,
    createdAt: T0,
    updatedAt: T0,
    revision: 1,
    candidateRejections: [],
    ...overrides,
  });
}

export const FAILURE: AttemptError = { code: 'SYNTHETIC_FAILURE', message: 'synthetic failure', retryable: false, delivery: 'unknown' };

export function validAttempt(taskId = 'task_1', attemptNo = 1, overrides: Partial<TaskAttempt> = {}): TaskAttempt {
  return TaskAttemptSchema.parse({
    schemaVersion: 1,
    attemptId: `attempt-${taskId}-${attemptNo}`,
    taskId,
    attemptNo,
    createdBy: HUMAN,
    createdAt: T0,
    status: 'PENDING',
    ...overrides,
  });
}

export function validRejection(attemptId: string, overrides: Partial<CandidateRejection> = {}): CandidateRejection {
  return {
    rejectionId: 'rej-1',
    attemptId,
    rejectedAt: T0,
    rejectedBy: HUMAN,
    reason: 'synthetic human rejection',
    ...overrides,
  };
}

export function validAccepted(task: ProductionTask, attempt: TaskAttempt, overrides: Partial<AcceptedTaskResult> = {}): AcceptedTaskResult {
  const out = attempt.outputRef ?? artifact('a');
  return AcceptedTaskResultSchema.parse({
    schemaVersion: 1,
    resultId: `result-${task.taskId}`,
    taskId: task.taskId,
    attemptId: attempt.attemptId,
    outputRef: out,
    hash: out.sha256,
    acceptedAt: T1,
    acceptedBy: HUMAN,
    qc: { status: 'PASS' },
    ...overrides,
  });
}

export function freshStore(now: () => string = () => T1): InMemoryBusinessStore {
  return new InMemoryBusinessStore(undefined, now);
}

export function openWithPending(store: InMemoryBusinessStore, taskId = 'task_1') {
  store.createTask(taskInput(taskId));
  const attempt = store.beginAttempt(taskId, { actor: HUMAN });
  return { taskId, attempt };
}

export function makeAwaiting(store: InMemoryBusinessStore, taskId = 'task_1') {
  openWithPending(store, taskId);
  const attempt = store.currentAttempt(taskId)!;
  if (attempt.status === 'PENDING') {
    store.transitionAttempt({ attemptId: attempt.attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
  }
  if (store.getAttempt(attempt.attemptId)!.status === 'RUNNING') {
    store.transitionAttempt({
      attemptId: attempt.attemptId,
      expectedStatus: 'RUNNING',
      to: 'SUCCEEDED',
      patch: { outputRef: artifact('a') },
    });
  }
  const t = store.getTask(taskId)!;
  if (t.status === 'OPEN') store.transitionTask({ taskId, expectedRevision: t.revision, to: 'AWAITING_ACCEPTANCE' });
  return { task: store.getTask(taskId)!, attempt: store.currentAttempt(taskId)! };
}

export function markFailed(store: InMemoryBusinessStore, attemptId: string) {
  let a = store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') {
    store.transitionAttempt({ attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    a = store.getAttempt(attemptId)!;
  }
  if (a.status === 'RUNNING') {
    store.transitionAttempt({ attemptId, expectedStatus: 'RUNNING', to: 'FAILED', patch: { error: FAILURE } });
  }
  return store.getAttempt(attemptId)!;
}

export function markUnknown(store: InMemoryBusinessStore, attemptId: string) {
  let a = store.getAttempt(attemptId)!;
  if (a.status === 'PENDING') {
    store.transitionAttempt({ attemptId, expectedStatus: 'PENDING', to: 'RUNNING', patch: { workerId: 'worker-1' } });
    a = store.getAttempt(attemptId)!;
  }
  if (a.status === 'RUNNING') {
    store.transitionAttempt({ attemptId, expectedStatus: 'RUNNING', to: 'UNKNOWN' });
  }
  return store.getAttempt(attemptId)!;
}

export function acceptCurrent(store: InMemoryBusinessStore, taskId = 'task_1') {
  const task = store.getTask(taskId)!;
  const attempt = store.currentAttempt(taskId)!;
  return store.appendAcceptedResult(validAccepted(task, attempt));
}

export function expectStoreError(fn: () => unknown, code: string): StoreError {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(StoreError);
    expect((e as StoreError).code).toBe(code);
    return e as StoreError;
  }
  throw new Error(`expected StoreError ${code} but operation did not throw`);
}
