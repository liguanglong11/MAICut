import { afterAll, describe, expect, it } from 'vitest';
import RedisMock from 'ioredis-mock';
import { RedisEnhanceStore } from './queue.js';
import type { EnhanceJob } from './types.js';

const client = new RedisMock();
const store = new RedisEnhanceStore(client as any);
const job = (id: string): EnhanceJob => ({
  id, docId: 'doc_1', status: 'queued', total: 1, done: 0, failed: 0,
  ops: ['denoise'], replace: false, assetIds: ['a1'], results: [], createdAt: new Date().toISOString(),
});

afterAll(async () => { await store.close(); });

describe('P8 Redis 增强队列适配器', () => {
  it('任务 JSON/列表/队列', async () => {
    await store.save(job('j1'));
    await store.enqueue('j1');
    expect((await store.get('j1'))?.docId).toBe('doc_1');
    expect((await store.list()).map((j) => j.id)).toContain('j1');
    const st = await store.stats();
    expect(st.backend).toBe('redis');
    expect(st.streamLength).toBeTypeOf('number');
  });

  it('claim 互斥、取消 marker、文档锁', async () => {
    expect(await store.claim('j1', 'i1')).toBe(true);
    expect(await store.claim('j1', 'i2')).toBe(false);
    await store.heartbeat('j1', 'i1');
    expect(await store.isCanceled('j1')).toBe(false);
    await store.cancel('j1');
    expect(await store.isCanceled('j1')).toBe(true);
    await store.release('j1');

    expect(await store.lockDoc('doc_1', 'j1', 'i1')).toBe(true);
    expect(await store.lockDoc('doc_1', 'j2', 'i2')).toBe(false);
    await store.heartbeatDoc('doc_1', 'j1', 'i1');
    await store.unlockDoc('doc_1', 'j1', 'i1');
    expect(await store.lockDoc('doc_1', 'j2', 'i2')).toBe(true);
  });
});
