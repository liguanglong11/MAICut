import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDoc, __resetStore } from '../server/store.js';
import { putAsset } from '../assets/store.js';
import { __resetEnhanceJobs, cancelEnhanceJob, getEnhanceJob, initEnhanceJobs, startEnhanceBatch } from './jobs.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-enh-job-'));
const prev = process.env.MAICUT_DATA;
const ffmpeg = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wait = async (id: string) => {
  for (let i = 0; i < 100; i++) { const j = getEnhanceJob(id); if (j && ['done', 'failed', 'canceled'].includes(j.status)) return j; await sleep(50); }
  return getEnhanceJob(id)!;
};

const doc = (url: string) => ({
  version: '1.0', source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_voice', type: 'audio', z: 0 }],
  assets: {
    a1: { id: 'a1', hash: 'a1234567', type: 'audio', durationSec: 1, url, provenance: { source: 'upload', aiGenerated: false } },
    a2: { id: 'a2', hash: 'a2234567', type: 'audio', durationSec: 1, url, provenance: { source: 'upload', aiGenerated: false } },
  },
  items: [
    { id: 'b1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'a1', src: url },
    { id: 'b2', type: 'audio', track: 't_voice', from: 30, durationInFrames: 30, assetId: 'a2', src: url },
  ],
});

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  __resetStore();
  const wav = join(dir, 'src.wav');
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=duration=1:amplitude=0.02', '-ar', '48000', '-ac', '1', wav]);
  const put = putAsset(readFileSync(wav), 'vo', 'wav');
  (globalThis as any).__src = put.src;
});
afterAll(() => {
  if (prev == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prev;
  rmSync(dir, { recursive: true, force: true });
});

describe('P8 批量增强任务', () => {
  it('后台串行处理两个资产，逐项落版本', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    const job = startEnhanceBatch(entry.id, ['a1', 'a2'], ['denoise', 'loudnorm'], false, 1);
    const done = await wait(job.id);
    expect(done.status).toBe('done');
    expect(done.done).toBe(2);
    expect(done.failed).toBe(0);
    expect(done.version).toBeGreaterThan(1);
    expect(done.results.every((r) => r.ok)).toBe(true);
  });

  it('并发限制：第二个任务排队，取消排队任务', async () => {
    const e1 = createDoc(doc((globalThis as any).__src) as any);
    const e2 = createDoc(doc((globalThis as any).__src) as any);
    const j1 = startEnhanceBatch(e1.id, ['a1'], ['denoise'], false, 1);
    const j2 = startEnhanceBatch(e2.id, ['a1'], ['denoise'], false, 1);
    expect(j1.status).toBe('processing');
    expect(j2.status).toBe('queued');
    expect(cancelEnhanceJob(j2.id)).toBe(true);
    expect(j2.status).toBe('canceled');
    expect((await wait(j1.id)).status).toBe('done');
  });

  it('重启后从 enhance-jobs.json 恢复已完成任务', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    const job = startEnhanceBatch(entry.id, ['a1'], ['denoise'], false, 1);
    const done = await wait(job.id);
    expect(done.status).toBe('done');
    __resetEnhanceJobs();
    initEnhanceJobs();
    const restored = getEnhanceJob(job.id);
    expect(restored?.status).toBe('done');
    expect(restored?.results.length).toBe(1);
  });

  it('未完成 processing 任务重启后重新排队并完成', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    __resetEnhanceJobs();
    writeFileSync(join(dir, 'enhance-jobs.json'), JSON.stringify([{
      id: 'enj_restore', docId: entry.id, status: 'processing', total: 1, done: 0, failed: 0, results: [],
      version: 1, ops: ['denoise'], replace: false, assetIds: ['a1'], createdAt: new Date().toISOString(),
    }]));
    initEnhanceJobs();
    const done = await wait('enj_restore');
    expect(done.status).toBe('done');
    expect(done.done).toBe(1);
  });

  it('其他实例持有 claim 时不重复执行', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    __resetEnhanceJobs();
    writeFileSync(join(dir, 'enhance-jobs', 'enj_claimed.json'), JSON.stringify({
      id: 'enj_claimed', docId: entry.id, status: 'queued', total: 1, done: 0, failed: 0, results: [],
      version: 1, ops: ['denoise'], replace: false, assetIds: ['a1'], createdAt: new Date().toISOString(),
    }));
    writeFileSync(join(dir, 'enhance-jobs', 'enj_claimed.claim'), JSON.stringify({ instance: 'other', pid: 1, heartbeatAt: new Date().toISOString() }));
    initEnhanceJobs();
    await sleep(200);
    const a = getEnhanceJob('enj_claimed');
    expect(a?.status).toBe('queued');
    expect(a?.results.length).toBe(0);
    rmSync(join(dir, 'enhance-jobs', 'enj_claimed.claim'), { force: true });
    __resetEnhanceJobs();
    initEnhanceJobs();
    await wait('enj_claimed');
    expect(getEnhanceJob('enj_claimed')?.status).toBe('done');
  });

  it('同一文档被其他实例持锁时排队，锁释放后自动执行', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    __resetEnhanceJobs();
    const lock = join(dir, 'enhance-docs', createHash('sha1').update(entry.id).digest('hex').slice(0, 16) + '.lock');
    mkdirSync(join(dir, 'enhance-docs'), { recursive: true });
    writeFileSync(lock, JSON.stringify({ instance: 'other', pid: 1, jobId: 'other-job', heartbeatAt: new Date().toISOString() }));
    const job = startEnhanceBatch(entry.id, ['a1'], ['denoise'], false, 1);
    await sleep(200);
    expect(getEnhanceJob(job.id)?.status).toBe('queued');
    rmSync(lock, { force: true });
    const done = await wait(job.id);
    expect(done.status).toBe('done');
  });

  it('取消后停止后续资产', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    const job = startEnhanceBatch(entry.id, ['a1', 'a2'], ['denoise'], false, 1);
    expect(cancelEnhanceJob(job.id)).toBe(true);
    const done = await wait(job.id);
    expect(done.status).toBe('canceled');
  });
});
