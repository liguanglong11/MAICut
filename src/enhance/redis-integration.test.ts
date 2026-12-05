import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RedisEnhanceStore, resetEnhanceStoreForTest, setEnhanceStoreForTest } from './queue.js';
import { __resetEnhanceJobs, getEnhanceJob, initEnhanceJobs, startEnhanceBatch } from './jobs.js';
import { createDoc, __resetStore } from '../server/store.js';
import { putAsset } from '../assets/store.js';

const url = process.env.REDIS_TEST_URL;
const d = url ? describe : describe.skip;
const dir = mkdtempSync(join(tmpdir(), 'maicut-redis-real-'));
const ffmpeg = join(process.cwd(), 'bin/ffmpeg');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

d('P8 真实 Redis 集成', () => {
  let client: any;
  let store: RedisEnhanceStore;
  const prev = process.env.MAICUT_DATA;

  beforeAll(async () => {
    client = new Redis(url!, { maxRetriesPerRequest: 2 });
    await client.flushdb();
    store = new RedisEnhanceStore(client);
    process.env.MAICUT_DATA = dir;
    __resetStore();
    setEnhanceStoreForTest(store);
  });
  afterAll(async () => {
    __resetEnhanceJobs();
    await new Promise((r) => setTimeout(r, 50));
    resetEnhanceStoreForTest();
    await store?.close();
    if (prev == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prev;
    rmSync(dir, { recursive: true, force: true });
  });

  it('Stream 消费组投递并 ack', async () => {
    await store.pollQueue('consumer-a'); // 先建组
    const job: any = { id: 'rj1', docId: 'd1', status: 'queued', total: 1, done: 0, failed: 0, ops: ['denoise'], replace: false, assetIds: ['a1'], results: [], createdAt: new Date().toISOString() };
    await store.save(job);
    await store.enqueue('rj1');
    const msgs = await store.pollQueue('consumer-a');
    expect(msgs.map((m) => m.jobId)).toContain('rj1');
    const msg = msgs.find((m) => m.jobId === 'rj1')!;
    const stream = 'maicut:enhance:stream', group = 'maicut:enhance:group';
    const stats1 = await store.stats();
    expect(stats1.pending).toBeGreaterThan(0);
    expect(stats1.messages?.length).toBeGreaterThan(0);
    const pendingBefore: any = await client.xpending(stream, group);
    expect(Number(pendingBefore?.[0] ?? 0)).toBeGreaterThan(0);
    await store.ack('rj1', msg.messageId);
    const pendingAfter: any = await client.xpending(stream, group);
    expect(Number(pendingAfter?.[0] ?? 0)).toBe(0);
    expect((await store.stats()).pending).toBe(0);
    expect(await store.pollQueue('consumer-a')).toEqual([]);
  });

  it('真实 Redis 引擎执行增强任务', async () => {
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
    const pending: any = await client.xpending('maicut:enhance:stream', 'maicut:enhance:group');
    expect(Number(pending?.[0] ?? 0)).toBe(0);
  });
});
