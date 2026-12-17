import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type * as RenderModule from './render.js';

const ORIGINAL_ENV = {
  MAICUT_DATA: process.env.MAICUT_DATA,
  MAICUT_JOBS_DIR: process.env.MAICUT_JOBS_DIR,
  RENDER_DISABLED: process.env.RENDER_DISABLED,
  MAICUT_OUTPUT_DIR: process.env.MAICUT_OUTPUT_DIR,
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
  const out = join(root, 'out');
  process.env.MAICUT_OUTPUT_DIR = out;
  return { root, data, jobs, out, stateFile: join(data, 'render-jobs.json') };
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

  it('14. state temp write ENOSPC rejects enqueue, rolls back memory and leaves old state intact', async () => {
    const e = setupEnv();
    const r = await loadRender();
    r.enqueueRender('doc_a', 1, {});
    const good = readFileSync(e.stateFile, 'utf8');
    const before = readdirSync(e.jobs).sort();
    let writeCalls = 0;
    r.__setStateWriteFsForTests({
      writeFileSync: (() => {
        writeCalls += 1;
        throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' });
      }) as any,
    });
    let error: any;
    try { r.enqueueRender('doc_b', 1, {}); } catch (err) { error = err; }
    expect(writeCalls).toBe(1);
    expect(error?.code).toBe('JOB_STATE_UNAVAILABLE');
    expect(String(error?.message)).toContain('持久化失败');
    expect(readFileSync(e.stateFile, 'utf8')).toBe(good);
    expect(readdirSync(e.jobs).sort()).toEqual(before);
    expect(() => r.listJobs()).toThrow(/持久化失败/);
    expect(() => r.enqueueRender('doc_c', 1, {})).toThrow(/持久化失败/);
    expect(JSON.parse(readFileSync(e.stateFile, 'utf8')).jobs).toHaveLength(1);
  });

  it('15. state rename EACCES fails closed, leaves state untouched and removes temp', async () => {
    const e = setupEnv();
    const r = await loadRender();
    r.enqueueRender('doc_a', 1, {});
    const good = readFileSync(e.stateFile, 'utf8');
    r.__setStateWriteFsForTests({
      renameSync: (() => { throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }); }) as any,
    });
    expect(() => r.enqueueRender('doc_b', 1, {})).toThrow(/持久化失败/);
    expect(readFileSync(e.stateFile, 'utf8')).toBe(good);
    expect(readdirSync(e.data).filter((x) => x.endsWith('.tmp'))).toHaveLength(0);
  });

  it('16. recovery save failure during ensureLoaded remains fail-closed', async () => {
    const e = setupEnv();
    const r1 = await loadRender();
    r1.enqueueRender('doc_a', 1, {});
    const original = readFileSync(e.stateFile, 'utf8');
    vi.resetModules();
    const r2 = await loadRender();
    r2.__setStateWriteFsForTests({
      writeFileSync: (() => { throw Object.assign(new Error('EIO: I/O error'), { code: 'EIO' }); }) as any,
    });
    expect(() => r2.listJobs()).toThrow(/持久化失败/);
    expect(readFileSync(e.stateFile, 'utf8')).toBe(original);
    expect(() => r2.listJobs()).toThrow(/持久化失败/);
    expect(() => r2.getJob('job_1')).toThrow(/持久化失败/);
    expect(() => r2.enqueueRender('doc_b', 1, {})).toThrow(/持久化失败/);
  });

  it('17. pump save failure resets running and does not continue the queue', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    let writeCalls = 0;
    r.__setStateWriteFsForTests({
      writeFileSync: ((file: any, data: any) => {
        writeCalls += 1;
        if (writeCalls === 2) throw Object.assign(new Error('EIO: state write failed'), { code: 'EIO' });
        return writeFileSync(file, data);
      }) as any,
    });
    let childCalled = false;
    r.__setRunChildForTests((async () => { childCalled = true; }) as any);
    const job = r.enqueueRender('doc_a', 1, {});
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(writeCalls).toBe(2);
    expect(childCalled).toBe(false);
    expect(job.status).toBe('rendering');
    expect(r.__getRenderRuntimeForTests().running).toBe(false);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toContain('持久化失败');
    expect(() => r.enqueueRender('doc_b', 1, {})).toThrow(/持久化失败/);
    expect(r.__getRenderRuntimeForTests().queueLength).toBe(0);
    const disk = JSON.parse(readFileSync(e.stateFile, 'utf8'));
    expect(disk.jobs[0].status).toBe('queued');
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob('job_1')?.status).toBe('failed');
    expect(r2.getJob('job_1')?.recoveryNeeded).toBe(true);
  });

  it('18. runChild turns onLine callback exceptions on stdout/stderr into rejection', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const script = join(e.root, 'emit.ts');
    for (const line of ["console.log('boom')", "console.error('boom')"]) {
      writeFileSync(script, `${line};\n`);
      await expect(r.runChild([script], () => { throw new Error('persist callback boom'); })).rejects.toThrow('persist callback boom');
    }
  });

  it('19. normal runner path commits output, persists done and recovers after restart', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    r.__setRunChildForTests((async (args: string[], onLine: (line: string) => void) => {
      onLine('render s1 0.1s');
      writeFileSync(args[args.indexOf('--out') + 1], 'FAKE-MP4');
    }) as any);
    const job = r.enqueueRender('doc_done', 1, {});
    for (let i = 0; i < 100 && r.getJob(job.id)?.status !== 'done'; i++) await new Promise((resolve) => setTimeout(resolve, 5));
    const done = r.getJob(job.id)!;
    expect(done.status).toBe('done');
    expect(done.output).toEqual({ file: join(e.jobs, 'job_1.mp4') });
    expect(readFileSync(join(e.jobs, 'job_1.mp4'), 'utf8')).toBe('FAKE-MP4');
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob('job_1')?.status).toBe('done');
    expect(r2.getJob('job_1')?.output?.file).toBe(join(e.jobs, 'job_1.mp4'));
    expect(r2.getJob('job_1')?.recoveryNeeded).toBeUndefined();
  });

  it('20. /api/render returns 503, never 202, when state persistence fails', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const { createApiServer } = await import('./http.js');
    const server = createApiServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as any).port;
    const base = `http://127.0.0.1:${port}`;
    try {
      const doc = {
        version: '1.0', source: { type: 'talking' },
        project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
        tracks: [{ id: 't_video', type: 'video', z: 10 }], assets: {},
        items: [{ id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } }],
      };
      const created = await (await fetch(base + '/api/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc }) })).json() as any;
      expect(created.id).toBeTruthy();
      r.__setStateWriteFsForTests({
        writeFileSync: (() => { throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' }); }) as any,
      });
      const res = await fetch(base + '/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: created.id }) });
      const body = await res.json() as any;
      expect(res.status).toBe(503);
      expect(body.code).toBe('JOB_STATE_UNAVAILABLE');
      expect(String(body.error)).toContain('持久化失败');
      expect(existsSync(join(e.jobs, 'job_1.json'))).toBe(false);
      expect(existsSync(e.stateFile)).toBe(false);
      expect((await fetch(base + '/api/jobs')).status).toBe(503);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('21. persistence error in an onLine progress callback is caught, resets running and latches state', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    let writes = 0;
    r.__setStateWriteFsForTests({
      writeFileSync: ((file: any, data: any) => {
        writes += 1;
        if (writes === 3) throw Object.assign(new Error('EIO on progress'), { code: 'EIO' });
        return writeFileSync(file, data);
      }) as any,
    });
    r.__setRunChildForTests((async (_args: string[], onLine: (line: string) => void) => {
      onLine('render s1 1.2s');
    }) as any);
    r.enqueueRender('doc_a', 1, {});
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(writes).toBe(3);
    expect(r.__getRenderRuntimeForTests().running).toBe(false);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toContain('持久化失败');
    expect(() => r.listJobs()).toThrow(/持久化失败/);
    expect(e).toBeTruthy();
  });

  it('22. ordinary runner failure marks job failed persistently and allows the next job', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    r.__setRunChildForTests((async () => { throw new Error('boom child'); }) as any);
    const first = r.enqueueRender('doc_fail', 1, {});
    for (let i = 0; i < 100 && r.getJob(first.id)?.status === 'rendering'; i++) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(r.getJob(first.id)?.status).toBe('failed');
    expect(r.getJob(first.id)?.error).toContain('boom child');
    expect(r.getJob(first.id)?.output).toBeNull();
    expect(r.__getRenderRuntimeForTests().running).toBe(false);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toBeNull();
    expect(JSON.parse(readFileSync(e.stateFile, 'utf8')).jobs[0].status).toBe('failed');

    r.__setRunChildForTests((async (args: string[], onLine: (line: string) => void) => {
      onLine('render s1 0.1s');
      writeFileSync(args[args.indexOf('--out') + 1], 'NEXT-MP4');
    }) as any);
    const second = r.enqueueRender('doc_next', 1, {});
    for (let i = 0; i < 100 && r.getJob(second.id)?.status !== 'done'; i++) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(r.getJob(second.id)?.status).toBe('done');
    expect(r.getJob(second.id)?.output).toEqual({ file: join(e.jobs, 'job_2.mp4') });
  });

  it('23. a queued follow-up job is not started after state becomes untrustworthy', async () => {
    setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let runnerCalls = 0;
    r.__setRunChildForTests((async () => { runnerCalls += 1; await gate; }) as any);
    const first = r.enqueueRender('doc_a', 1, {});
    const second = r.enqueueRender('doc_b', 1, {});
    expect(second.id).toBe('job_2');
    expect(r.__getRenderRuntimeForTests().running).toBe(true);
    r.__setStateWriteFsForTests({
      writeFileSync: (() => { throw Object.assign(new Error('EIO: cannot save failure state'), { code: 'EIO' }); }) as any,
    });
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(runnerCalls).toBe(1);
    expect(r.__getRenderRuntimeForTests().running).toBe(false);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toContain('持久化失败');
    expect(r.__getRenderRuntimeForTests().queueLength).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(runnerCalls).toBe(1);
  });

  it('24. runChild callback exception kills the detached child and its descendant process group', async () => {
    const e = setupEnv();
    const r = await loadRender();
    const pidFile = join(e.root, 'tree-pids.json');
    const script = join(e.root, 'tree.mjs');
    writeFileSync(script, [
      "import { spawn } from 'node:child_process';",
      "import { writeFileSync } from 'node:fs';",
      "const descendant = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
      "writeFileSync(process.env.MAICUT_TEST_PIDFILE, JSON.stringify({ parent: process.pid, descendant: descendant.pid }));",
      "console.log('TRIGGER');",
      "setInterval(() => {}, 1000);",
    ].join('\n') + '\n');
    process.env.MAICUT_TEST_PIDFILE = pidFile;
    let pids: { parent: number; descendant: number } | undefined;
    try {
      await expect(r.runChild([script], (line) => {
        if (line.includes('TRIGGER')) throw new Error('persist callback boom');
      })).rejects.toThrow('persist callback boom');
      const saved = JSON.parse(readFileSync(pidFile, 'utf8')) as { parent: number; descendant: number };
      pids = saved;
      const alive = (pid: number) => {
        try { process.kill(pid, 0); return true; } catch (err: any) { return err.code !== 'ESRCH'; }
      };
      for (let i = 0; i < 200 && (alive(saved.parent) || alive(saved.descendant)); i++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(alive(saved.parent)).toBe(false);
      expect(alive(saved.descendant)).toBe(false);
    } finally {
      if (pids) {
        for (const pid of [pids.parent, pids.descendant]) {
          try { process.kill(pid, 'SIGKILL'); } catch { /* ignore */ }
        }
      }
      delete process.env.MAICUT_TEST_PIDFILE;
    }
  });

  it('25. final completion save failure removes the unregistered final and skips archive; restart recovers failed', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    let writeCalls = 0;
    r.__setStateWriteFsForTests({
      writeFileSync: ((file: any, data: any) => {
        writeCalls += 1;
        if (writeCalls === 3) throw Object.assign(new Error('EIO: final completion save failed'), { code: 'EIO' });
        return writeFileSync(file, data);
      }) as any,
    });
    r.__setRunChildForTests((async (args: string[]) => {
      writeFileSync(args[args.indexOf('--out') + 1], 'FINAL-MP4');
    }) as any);
    r.enqueueRender('doc_final', 1, {});
    for (let i = 0; i < 200 && r.__getRenderRuntimeForTests().stateLoadError === null; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(writeCalls).toBe(3);
    expect(r.__getRenderRuntimeForTests().running).toBe(false);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toContain('持久化失败');
    expect(existsSync(join(e.jobs, 'job_1.mp4'))).toBe(false);
    expect(existsSync(e.out)).toBe(false);
    expect(JSON.parse(readFileSync(e.stateFile, 'utf8')).jobs[0].status).toBe('rendering');
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob('job_1')?.status).toBe('failed');
    expect(r2.getJob('job_1')?.recoveryNeeded).toBe(true);
    expect(r2.getJob('job_1')?.output).toBeNull();
  });

  it('26. optional archive failure after persisted completion leaves job done with published null', async () => {
    const e = setupEnv();
    const archiveBlocker = join(e.root, 'archive-blocker');
    writeFileSync(archiveBlocker, 'not a directory');
    process.env.MAICUT_OUTPUT_DIR = archiveBlocker;
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    r.__setRunChildForTests((async (args: string[]) => {
      writeFileSync(args[args.indexOf('--out') + 1], 'ARCHIVE-FAIL-MP4');
    }) as any);
    const job = r.enqueueRender('doc_archive_fail', 1, {});
    for (let i = 0; i < 100 && r.getJob(job.id)?.status !== 'done'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const done = r.getJob(job.id)!;
    expect(done.status).toBe('done');
    expect(done.published).toBeNull();
    expect(done.output).toEqual({ file: join(e.jobs, 'job_1.mp4') });
    expect(existsSync(join(e.jobs, 'job_1.mp4'))).toBe(true);
    expect(JSON.parse(readFileSync(e.stateFile, 'utf8')).jobs[0].published).toBeNull();
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob('job_1')?.status).toBe('done');
    expect(r2.getJob('job_1')?.published).toBeNull();
    expect(r2.getJob('job_1')?.recoveryNeeded).toBeUndefined();
  });

  it('27. post-archive publication save failure keeps the already-persisted done output', async () => {
    const e = setupEnv();
    delete process.env.RENDER_DISABLED;
    const r = await loadRender();
    let writeCalls = 0;
    r.__setStateWriteFsForTests({
      writeFileSync: ((file: any, data: any) => {
        writeCalls += 1;
        if (writeCalls === 4) throw Object.assign(new Error('EIO: publication save failed'), { code: 'EIO' });
        return writeFileSync(file, data);
      }) as any,
    });
    r.__setRunChildForTests((async (args: string[]) => {
      writeFileSync(args[args.indexOf('--out') + 1], 'PUBLICATION-SAVE-MP4');
    }) as any);
    r.enqueueRender('doc_publication', 1, {});
    for (let i = 0; i < 200 && r.__getRenderRuntimeForTests().stateLoadError === null; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(writeCalls).toBe(4);
    expect(r.__getRenderRuntimeForTests().stateLoadError).toContain('持久化失败');
    expect(existsSync(join(e.jobs, 'job_1.mp4'))).toBe(true);
    expect(readdirSync(e.out)).toHaveLength(1);
    const disk = JSON.parse(readFileSync(e.stateFile, 'utf8'));
    expect(disk.jobs[0].status).toBe('done');
    expect(disk.jobs[0].output).toEqual({ file: join(e.jobs, 'job_1.mp4') });
    expect(disk.jobs[0].published).toBeUndefined();
    vi.resetModules();
    const r2 = await loadRender();
    expect(r2.getJob('job_1')?.status).toBe('done');
    expect(r2.getJob('job_1')?.output?.file).toBe(join(e.jobs, 'job_1.mp4'));
    expect(r2.getJob('job_1')?.published).toBeUndefined();
  });
});
