/**
 * Copied test-only Batch B model for Batch C harness use. Source: research/g1-batch-b/src/model.ts (accepted Batch B).
 * Modified only module path; not production code; not an approved schema.
 * Original header: MAICUT P0.5-04 G1 — Batch B VAL-06 test-only candidate model.
 * This is a research/test artifact, not production code and not an approved schema.
 * It implements the R3 candidate field shapes and pure state-transition tables.
 */
import { z } from 'zod';

export const TASK_STATUSES = ['OPEN', 'AWAITING_ACCEPTANCE', 'ACCEPTED', 'CANCELED'] as const;
export const ATTEMPT_STATUSES = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELED', 'UNKNOWN'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const TaskStatusSchema = z.enum(TASK_STATUSES);
export const AttemptStatusSchema = z.enum(ATTEMPT_STATUSES);

export const IsoInstantSchema = z
  .string()
  .datetime({ offset: true })
  .refine((v) => v.endsWith('Z'), { message: 'must be a UTC RFC3339 instant ending Z' });
export const Sha256HexSchema = z.string().regex(/^[0-9a-f]{64}$/, 'must be lowercase 64-hex sha256');

export const ActorRefSchema = z
  .object({ kind: z.enum(['human', 'role', 'system']), id: z.string().min(1) })
  .strict();

export const InputRefSchema = z
  .object({
    kind: z.enum(['document_version', 'asset', 'external_file']),
    id: z.string().min(1),
    version: z.number().int().min(1).optional(),
    sha256: Sha256HexSchema,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.kind === 'document_version' && v.version === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['version'], message: 'version is required for document_version' });
    }
  });

export const ArtifactRefSchema = z
  .object({
    artifactId: z.string().min(1),
    uri: z.string().min(1),
    sha256: Sha256HexSchema,
    bytes: z.number().int().nonnegative(),
    mime: z.string().optional(),
  })
  .strict();

export const AttemptErrorSchema = z
  .object({
    code: z.string().min(1),
    message: z.string(),
    retryable: z.boolean(),
    delivery: z.enum(['not_sent', 'maybe_sent', 'unknown', 'completed']),
  })
  .strict();

export const CostRecordSchema = z
  .object({ amountUsd: z.number().nonnegative(), source: z.enum(['provider', 'estimated', 'manual']) })
  .strict();

export const CandidateRejectionSchema = z
  .object({
    rejectionId: z.string().min(1),
    attemptId: z.string().min(1),
    rejectedAt: IsoInstantSchema,
    rejectedBy: ActorRefSchema,
    reason: z.string().min(1).optional(),
  })
  .strict();

export const QcSchema = z
  .object({
    status: z.literal('PASS'),
    checkedAt: IsoInstantSchema.optional(),
    reportRef: z.string().optional(),
    findings: z.array(z.string()).optional(),
  })
  .strict();

const productionTaskBase = z
  .object({
    schemaVersion: z.literal(1),
    taskId: z.string().min(1),
    goal: z.string().min(1),
    inputRefs: z.array(InputRefSchema).min(1),
    status: TaskStatusSchema,
    createdBy: ActorRefSchema,
    priority: z.number().int().min(0).default(0),
    createdAt: IsoInstantSchema,
    updatedAt: IsoInstantSchema,
    revision: z.number().int().min(1),
    deadlineAt: IsoInstantSchema.optional(),
    acceptedResultId: z.string().min(1).optional(),
    candidateRejections: z.array(CandidateRejectionSchema).default([]),
    canceledAt: IsoInstantSchema.optional(),
  })
  .strict();

export const ProductionTaskSchema = productionTaskBase.superRefine((v, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (v.status === 'ACCEPTED' && !v.acceptedResultId) issue('acceptedResultId', 'required when status is ACCEPTED');
  if (v.status !== 'ACCEPTED' && v.acceptedResultId) issue('acceptedResultId', 'must be absent unless status is ACCEPTED');
  if (v.status === 'CANCELED' && !v.canceledAt) issue('canceledAt', 'required when status is CANCELED');
  if (v.status !== 'CANCELED' && v.canceledAt) issue('canceledAt', 'must be absent unless status is CANCELED');
  const seen = new Set<string>();
  for (const r of v.candidateRejections) {
    if (seen.has(r.attemptId)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['candidateRejections'], message: `duplicate rejection for attempt ${r.attemptId}` });
    }
    seen.add(r.attemptId);
  }
});

export const LeaseSchema = z
  .object({ owner: z.string().min(1), expiresAt: IsoInstantSchema, fencingToken: z.number().int().nonnegative() })
  .strict();

const taskAttemptBase = z
  .object({
    schemaVersion: z.literal(1),
    attemptId: z.string().min(1),
    taskId: z.string().min(1),
    attemptNo: z.number().int().min(1),
    createdBy: ActorRefSchema,
    retryOfAttemptId: z.string().min(1).optional(),
    createdAt: IsoInstantSchema,
    status: AttemptStatusSchema,
    workerId: z.string().min(1).optional(),
    lease: LeaseSchema.optional(),
    startedAt: IsoInstantSchema.optional(),
    finishedAt: IsoInstantSchema.optional(),
    error: AttemptErrorSchema.optional(),
    rendererVersion: z.string().optional(),
    cost: CostRecordSchema.optional(),
    outputRef: ArtifactRefSchema.optional(),
  })
  .strict();

export const TaskAttemptSchema = taskAttemptBase.superRefine((v, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (v.status === 'SUCCEEDED' && !v.outputRef) issue('outputRef', 'required for SUCCEEDED attempt');
  if (v.status === 'FAILED' && !v.error) issue('error', 'required for FAILED attempt');
  if (v.retryOfAttemptId === v.attemptId) issue('retryOfAttemptId', 'an attempt cannot retry itself');
});

export const AcceptedTaskResultSchema = z
  .object({
    schemaVersion: z.literal(1),
    resultId: z.string().min(1),
    taskId: z.string().min(1),
    attemptId: z.string().min(1),
    outputRef: ArtifactRefSchema,
    hash: Sha256HexSchema,
    acceptedAt: IsoInstantSchema,
    acceptedBy: ActorRefSchema,
    qc: QcSchema,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.hash !== v.outputRef.sha256) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['hash'], message: 'accepted.hash must equal outputRef.sha256' });
    }
  });

export type ActorRef = z.infer<typeof ActorRefSchema>;
export type InputRef = z.infer<typeof InputRefSchema>;
export type ArtifactRef = z.infer<typeof ArtifactRefSchema>;
export type AttemptError = z.infer<typeof AttemptErrorSchema>;
export type CostRecord = z.infer<typeof CostRecordSchema>;
export type CandidateRejection = z.infer<typeof CandidateRejectionSchema>;
export type ProductionTask = z.infer<typeof ProductionTaskSchema>;
export type TaskAttempt = z.infer<typeof TaskAttemptSchema>;
export type AcceptedTaskResult = z.infer<typeof AcceptedTaskResultSchema>;

/** Candidate state adjacency (Task): the legal unguarded edges in the R3 table. */
export const TASK_ADJACENCY: Record<TaskStatus, readonly TaskStatus[]> = {
  OPEN: ['AWAITING_ACCEPTANCE', 'CANCELED'],
  AWAITING_ACCEPTANCE: ['OPEN', 'ACCEPTED', 'CANCELED'],
  ACCEPTED: [],
  CANCELED: [],
};

/** Candidate state adjacency (Attempt): terminal states have no outgoing edges. */
export const ATTEMPT_ADJACENCY: Record<AttemptStatus, readonly AttemptStatus[]> = {
  PENDING: ['RUNNING', 'CANCELED'],
  RUNNING: ['SUCCEEDED', 'FAILED', 'CANCELED', 'UNKNOWN'],
  UNKNOWN: ['SUCCEEDED', 'FAILED', 'CANCELED'],
  SUCCEEDED: [],
  FAILED: [],
  CANCELED: [],
};

export const ATTEMPT_TERMINAL_STATUSES: readonly AttemptStatus[] = ['SUCCEEDED', 'FAILED', 'CANCELED'];

export type TaskTransitionContext = {
  currentAttemptStatus?: AttemptStatus | null;
  currentAttemptRejected?: boolean;
  acceptedResultExists?: boolean;
};

/** Guarded Task transition check (R3 table). The store uses this for non-accept transitions. */
export function isTaskTransitionAllowed(from: TaskStatus, to: TaskStatus, ctx: TaskTransitionContext = {}): boolean {
  if (!TASK_ADJACENCY[from].includes(to)) return false;
  if (from === 'OPEN' && to === 'AWAITING_ACCEPTANCE') {
    return ctx.currentAttemptStatus === 'SUCCEEDED' && ctx.currentAttemptRejected !== true && ctx.acceptedResultExists !== true;
  }
  if (from === 'AWAITING_ACCEPTANCE' && to === 'OPEN') return ctx.currentAttemptRejected === true;
  if (from === 'AWAITING_ACCEPTANCE' && to === 'ACCEPTED') return ctx.acceptedResultExists === true;
  if (to === 'CANCELED') return ctx.acceptedResultExists !== true;
  return true;
}

export function isAttemptTransitionAllowed(from: AttemptStatus, to: AttemptStatus): boolean {
  return ATTEMPT_ADJACENCY[from].includes(to);
}

export function isAttemptTerminal(status: AttemptStatus): boolean {
  return ATTEMPT_TERMINAL_STATUSES.includes(status);
}


/** HDR-required concept → candidate field map (VAL-06 traceability; not a production promise). */
export const HDR_FIELD_MAP = {
  productionTask: { id: 'taskId', objective: 'goal', inputRefs: 'inputRefs', status: 'status', creator: 'createdBy', priority: 'priority' },
  taskAttempt: { taskId: 'taskId', attemptNo: 'attemptNo', worker: 'workerId', lease: 'lease', start: 'startedAt', end: 'finishedAt', error: 'error', rendererVersion: 'rendererVersion', cost: 'cost', outputRef: 'outputRef' },
  acceptedTaskResult: { taskId: 'taskId', attemptId: 'attemptId', outputRef: 'outputRef', hash: 'hash', acceptedAt: 'acceptedAt', acceptedBy: 'acceptedBy', qc: 'qc' },
} as const;
