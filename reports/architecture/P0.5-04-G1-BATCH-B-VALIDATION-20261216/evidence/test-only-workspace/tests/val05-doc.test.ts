import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DOC = fs.readFileSync(path.resolve(HERE, '../design/VAL-05-DESIGN-CONTRACT.md'), 'utf8');

describe('VAL-05 — design cases V05-DOC-01..05', () => {
  it('V05-DOC-01 — ownership matrix gives every concept one authoritative owner', () => {
    expect(DOC).toContain('V05-DOC-01');
    expect(DOC).toContain('one authoritative owner');
    for (const token of ['ProductionTask', 'TaskAttempt', 'AcceptedTaskResult', 'Queue message', 'lease', 'Provider request', 'Source artifact', 'Candidate rejection']) expect(DOC).toContain(token);
    expect(DOC).toContain('queue is at-least-once delivery only');
    expect(DOC).toContain('No concept has an “either store or queue” truth');
    expect(DOC).toMatch(/authoritative owner/i);
    expect(DOC).toContain('MAICUT business store → ProductionTask');
  });

  it('V05-DOC-02 — Task/Attempt state machines + sequence name guards and no queue state', () => {
    expect(DOC).toContain('V05-DOC-02');
    for (const s of ['OPEN', 'AWAITING_ACCEPTANCE', 'ACCEPTED', 'CANCELED', 'PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELED', 'UNKNOWN']) expect(DOC).toContain(s);
    expect(DOC).toContain('Queue/job values such as `queued`, `rendering`, `done` are not TaskStates');
    expect(DOC).toContain('queue ACK/done is NOT accepted');
    expect(DOC).toContain('future D-09: QC + Human acceptance → AcceptedTaskResult');
    expect(DOC).toContain('AWATING_ACCEPTANCE'.replace('AWATING', 'AWAITING'));
    expect(DOC).toContain('No arrow writes `AcceptedTaskResult` from worker or queue');
    expect(DOC).toMatch(/guard/i);
  });

  it('V05-DOC-03 — queue-loss/crash explanation rejects blanket re-enqueue and names D-07 gap', () => {
    expect(DOC).toContain('V05-DOC-03');
    for (const token of ['at-least-once', 'non-durable', 'Reconcile', 'Blanket re-enqueue of all non-terminal tasks is explicitly rejected', 'D-07', 'outbox', 'Queue done ≠ accepted', 'POC-01, 05, 06, 10, 11, 12']) expect(DOC).toContain(token);
    expect(DOC).toContain('only lost object is a DeliveryHint');
    expect(DOC).toContain('No Task/Attempt/accepted record is deleted');
  });

  it('V05-DOC-04 — field-write/actor matrix and forbidden writers are explicit', () => {
    expect(DOC).toContain('V05-DOC-04');
    expect(DOC).toContain('Allowed actor/writer');
    for (const token of ['immutable', 'append-only', 'queue, worker direct write', 'terminal attempt immutable', 'AcceptedTaskResult', 'revision', 'process.env'.replace('process.env', 'no implicit expiry')]) expect(DOC).toContain(token);
    expect(DOC).toContain('worker report via the business command');
    expect(DOC).toContain('D-09 gate atomic append');
  });

  it('V05-DOC-05 — proposals map to D-05; H-B01/H-B02/H-B04 boundaries and waiver recorded', () => {
    expect(DOC).toContain('V05-DOC-05');
    expect(DOC).toContain('D-05 requirement');
    for (const token of ['H-B01', 'H-B02', 'H-B04', 'No waiver is needed', 'DOC conflicts', 'D-07', 'D-08', 'D-09', 'D-20', 'four-state']) expect(DOC).toContain(token);
    expect(DOC).toContain('No waiver is needed for this document review');
    expect(DOC).toContain('No unreviewed architecture assumption');
  });
});
