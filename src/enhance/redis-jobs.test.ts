import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import RedisMock from 'ioredis-mock';
import { createDoc, __resetStore } from '../server/store.js';
import { putAsset } from '../assets/store.js';
import { __resetEnhanceJobs, getEnhanceJob, initEnhanceJobs, startEnhanceBatch } from './jobs.js';
import { RedisEnhanceStore, resetEnhanceStoreForTest, setEnhanceStoreForTest } from './queue.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-redis-jobs-'));
const prev = process.env.MAICUT_DATA;
const ffmpeg = join(process.cwd(), 'bin/ffmpeg');
const client = new RedisMock();
const store = new RedisEnhanceStore(client as any);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  __resetStore();
  setEnhanceStoreForTest(store);
});
afterAll(async () => {
  __resetEnhanceJobs();
  resetEnhanceStoreForTest();
  await store.close();
  if (prev == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prev;
  rmSync(dir, { recursive: true, force: true });
});

describe('P8 Redis 任务引擎', () => {
  it('Redis 后端执行任务并落结果', async () => {
    const wav = join(dir, 'x.wav');
    execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=duration=1:amplitude=0.02', '-ar', '48000', '-ac', '1', wav]);
    const put = putAsset(readFileSync(wav), 'vo', 'wav');
    const doc: any = {
      version: '1.0', source: { type: 'talking' }, project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
      tracks: [{ id: 't_voice', type: 'audio', z: 0 }],
      assets: { a1: { id: 'a1', hash: 'a1234567', type: 'audio', durationSec: 1, url: put.src, provenance: { source: 'upload', aiGenerated: false } } },
      items: [{ id: 'b1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'a1', src: put.src }],
    };
    const entry = createDoc(doc);
    await initEnhanceJobs();
    const job = startEnhanceBatch(entry.id, ['a1'], ['denoise'], false, 1);
    let done = getEnhanceJob(job.id);
    for (let i = 0; i < 100 && done?.status !== 'done'; i++) { await sleep(50); done = getEnhanceJob(job.id); }
    expect(done?.status).toBe('done');
    expect(done?.done).toBe(1);
    expect(await store.get(job.id)).toBeTruthy();
  });
});
