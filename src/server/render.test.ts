import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type * as RenderModule from './render.js';

const ORIGINAL_ENV = {
  MAICUT_DATA: process.env.MAICUT_DATA,
  MAICUT_JOBS_DIR: process.env.MAICUT_JOBS_DIR,
  RENDER_DISABLED: process.env.RENDER_DISABLED,
};
let tempRoots: string[] = [];

function setupEnv() {
  const root = mkdtempSync(join(tmpdir(), 'maicut-render-test-'));
  tempRoots.push(root);
  const data = join(root, 'data');
  const jobs = join(root, 'jobs');
  mkdirSync(data, { recursive: true });
  mkdirSync(jobs, { recursive: true });
  process.env.MAICUT_DATA = data;
  process.env.MAICUT_JOBS_DIR = jobs;
  process.env.RENDER_DISABLED = '1';
  return { root, data, jobs, stateFile: join(data, 'render-jobs.json') };
}

async function loadRender(): Promise<typeof RenderModule> {
  return await import('./render.js') as typeof RenderModule;
}

beforeEach(() => {
  vi.resetModules();
  tempRoots = [];
});

afterEach(() => {
  for (const d of tempRoots) rmSync(d, { recursive: true, force: true });
  for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  vi.resetModules();
});

describe('render job persistence', () => {
  it('1. multiple created jobs have unique IDs and distinct planned output paths', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const jobs = await Promise.all([1, 2, 3].map((i) => Promise.resolve().then(() => r.enqueueRender(`doc_${i}`, 1, {}))));
    expect(new Set(jobs.map((j) => j.id)).size).toBe(3);
    expect(new Set(jobs.map((j) => join(e.jobs, `${j.id}.mp4`))).size).toBe(3);
    const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
    expect(saved.jobs).toHaveLength(3);
    expect(saved.nextSeq).toBe(4);
  });

  it('2. after restart new job continues above historical IDs and history is readable', async () => {
    const e = setupEnv();
    const r1 = await loadRender();
    const before = r1.enqueueRender('doc_a', 1, {});
    expect(before.id).toBe('job_1');

    vi.resetModules();
    const r2 = await loadRender();
    const history = r2.listJobs();
    expect(history.map((j) => j.id)).toContain('job_1');
    expect(r2.getJob('job_1')?.docId).toBe('doc_a');
    const after = r2.enqueueRender('doc_b', 1, {});
    expect(after.id).not.toBe(before.id);
    expect(after.id).toBe('job_2');
  });

  it('3. unfinished jobs become recovery-needed failures after restart; never success', async () => {
    const e = setupEnv();
    const r1 = await loadRender();
    r1.enqueueRender('doc_a', 1, {});
    // make the persisted job look like it was mid-render when the process died
    const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
    saved.jobs[0].status = 'rendering';
    saved.jobs[0].stages[0].state = 'running';
    saved.jobs[0].startedAt = new Date().toISOString();
    writeFileSync(e.stateFile, JSON.stringify(saved));
    vi.resetModules();
    const r2 = await loadRender();
    const j = r2.getJob('job_1')!;
    expect(j.status).toBe('failed');
    expect(j.recoveryNeeded).toBe(true);
    expect(j.error).toContain('人工检查');
    expect(j.output).toBeNull();
    expect(j.stages[0].state).toBe('failed');
  });

  it('4. completed stays completed, failed stays failed after restart', async () => {
    const e = setupEnv();
    const r1 = await loadRender();
    const a = r1.enqueueRender('doc_done', 1, {});
    const b = r1.enqueueRender('doc_failed', 1, {});
    const saved = JSON.parse(readFileSync(e.stateFile, 'utf8'));
    const jd = saved.jobs.find((x: any) => x.id === a.id);
    jd.status = 'done'; jd.progress = 1; jd.output = { file: join(e.jobs, `${jd.id}.mp4`) }; jd.doneAt = new Date().toISOString();
    const jf = saved.jobs.find((x: any) => x.id === b.id);
    jf.status = 'failed'; jf.error = 'KNOWN FAILURE'; jf.doneAt = new Date().toISOString();
    writeFileSync(e.stateFile, JSON.stringify(saved));
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob(a.id)?.status).toBe('done');
    expect(r2.getJob(a.id)?.recoveryNeeded).toBeUndefined();
    expect(r2.getJob(b.id)?.status).toBe('failed');
    expect(r2.getJob(b.id)?.error).toBe('KNOWN FAILURE');
    expect(r2.getJob(b.id)?.recoveryNeeded).toBeUndefined();
  });

  it('5. a pre-existing job output is never overwritten; allocation skips the collision', async () => {
    const e = setupEnv();
    const sentinel = join(e.jobs, 'job_1.mp4');
    writeFileSync(sentinel, 'PRE-EXISTING-OUTPUT');
    const r = await loadRender();
    const j = r.enqueueRender('doc_new', 1, {});
    expect(j.id).not.toBe('job_1');
    expect(readFileSync(sentinel, 'utf8')).toBe('PRE-EXISTING-OUTPUT');
  });

  it('6. commitRenderedOutput refuses to overwrite; successful commit removes temp', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const temp = join(e.jobs, 'candidate.tmp.mp4');
    const final = join(e.jobs, 'job_9.mp4');
    writeFileSync(temp, 'NEW-BYTES');
    writeFileSync(final, 'OLD-BYTES');
    expect(() => r.commitRenderedOutput(temp, final)).toThrow(/拒绝覆盖/);
    expect(readFileSync(final, 'utf8')).toBe('OLD-BYTES');
    expect(existsSync(temp)).toBe(true);
    rmSync(final);
    r.commitRenderedOutput(temp, final);
    expect(readFileSync(final, 'utf8')).toBe('NEW-BYTES');
    expect(existsSync(temp)).toBe(false);
  });

  it('7. corrupt state JSON is reported, blocks writes, and is never overwritten', async () => {
    const e = setupEnv();
    const corrupt = '{"version":1,"nextSeq":1,"jobs":[';
    writeFileSync(e.stateFile, corrupt);
    const r = await loadRender();

    let error: any;
    try { r.listJobs(); } catch (err) { error = err; }
    expect(error?.code).toBe('JOB_STATE_UNAVAILABLE');
    expect(error?.http).toBe(503);
    expect(String(error?.message)).toContain('状态恢复失败');
    expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
    expect(readFileSync(e.stateFile, 'utf8')).toBe(corrupt);
    expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
  });

  it('8. unreadable state file (EISDIR) is reported and left untouched', async () => {
    const e = setupEnv();
    mkdirSync(e.stateFile);
    writeFileSync(join(e.stateFile, 'marker'), 'KEEP');
    const r = await loadRender();

    expect(() => r.listJobs()).toThrow(/状态恢复失败/);
    expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
    expect(existsSync(e.stateFile)).toBe(true);
    expect(readFileSync(join(e.stateFile, 'marker'), 'utf8')).toBe('KEEP');
    expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
  });

  it('9. structurally invalid state is reported and not replaced', async () => {
    const e = setupEnv();
    const invalid = JSON.stringify({ version: 1, nextSeq: 1, jobs: [{ id: 'bad' }] });
    writeFileSync(e.stateFile, invalid);
    const r = await loadRender();

    expect(() => r.listJobs()).toThrow(/状态恢复失败/);
    expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
    expect(readFileSync(e.stateFile, 'utf8')).toBe(invalid);
  });

  it('10. COPYFILE_EXCL fallback failure removes only the partial file it created', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const temp = join(e.jobs, 'fallback.tmp.mp4');
    const final = join(e.jobs, 'fallback.mp4');
    writeFileSync(temp, 'NEW-BYTES');
    const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
    const enospc = Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });

    const err = (() => {
      try {
        r.commitRenderedOutput(temp, final, {
          linkSync: (() => { throw exdev; }) as any,
          copyFileSync: ((_src: string, dst: string) => {
            writeFileSync(dst, 'PARTIAL');
            throw enospc;
          }) as any,
        });
      } catch (caught) { return caught; }
    })();

    expect((err as any)?.code).toBe('ENOSPC');
    expect(existsSync(final)).toBe(false);
    expect(readFileSync(temp, 'utf8')).toBe('NEW-BYTES');
  });

  it('11. COPYFILE_EXCL fallback refuses a pre-existing destination and leaves it intact', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const temp = join(e.jobs, 'fallback.tmp.mp4');
    const final = join(e.jobs, 'fallback.mp4');
    writeFileSync(temp, 'NEW-BYTES');
    writeFileSync(final, 'OLD-BYTES');
    const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });

    expect(() => r.commitRenderedOutput(temp, final, {
      linkSync: (() => { throw exdev; }) as any,
    })).toThrow(/拒绝覆盖/);
    expect(readFileSync(final, 'utf8')).toBe('OLD-BYTES');
  });

  it('12. successful COPYFILE_EXCL fallback still commits and removes temp', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const temp = join(e.jobs, 'fallback.tmp.mp4');
    const final = join(e.jobs, 'fallback.mp4');
    writeFileSync(temp, 'NEW-BYTES');
    const exdev = Object.assign(new Error('EXDEV'), { code: 'EXDEV' });

    r.commitRenderedOutput(temp, final, { linkSync: (() => { throw exdev; }) as any });
    expect(readFileSync(final, 'utf8')).toBe('NEW-BYTES');
    expect(existsSync(temp)).toBe(false);
  });

  it('13. EACCES behind existsSync=false still fails closed and leaves the state file intact', async () => {
    const e = setupEnv();
    const state = JSON.stringify({ version: 1, nextSeq: 1, jobs: [] });
    writeFileSync(e.stateFile, state);
    chmodSync(e.data, 0o000);
    try {
      // existsSync would silently report false here; direct readFileSync reports EACCES.
      expect(existsSync(e.stateFile)).toBe(false);
      const r = await loadRender();
      expect(() => r.listJobs()).toThrow(/状态恢复失败/);
      expect(() => r.enqueueRender('doc_new', 1, {})).toThrow(/状态恢复失败/);
    } finally {
      chmodSync(e.data, 0o700);
    }
    expect(readFileSync(e.stateFile, 'utf8')).toBe(state);
    expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
  });
});
