import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { __resetRateLimit, hitRateLimit, paidBucket } from './rate-limit.js';
import { createApiServer } from './http.js';
import { __resetStore } from './store.js';

describe('限速核心', () => {
  it('rpm 次内放行，超出拒绝并给 retryAfter', () => {
    __resetRateLimit();
    const t = 1_000_000;
    expect(hitRateLimit('x', t, 2).allowed).toBe(true);
    expect(hitRateLimit('x', t + 1000, 2).allowed).toBe(true);
    const third = hitRateLimit('x', t + 2000, 2);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBe(58);
  });
  it('60 秒窗口滑过之后恢复', () => {
    __resetRateLimit();
    const t = 1_000_000;
    hitRateLimit('y', t, 1);
    expect(hitRateLimit('y', t + 30_000, 1).allowed).toBe(false);
    expect(hitRateLimit('y', t + 60_001, 1).allowed).toBe(true);
  });
  it('rpm=0 关闭', () => {
    __resetRateLimit();
    for (let i = 0; i < 100; i++) expect(hitRateLimit('z', 1000, 0).allowed).toBe(true);
  });
  it('只有付费路径 + 写方法算', () => {
    expect(paidBucket('POST', '/api/new-project')).toBe('ai');
    expect(paidBucket('POST', '/api/doc/doc_1/chat')).toBe('ai');
    expect(paidBucket('POST', '/api/doc/doc_1/translate-captions')).toBe('ai');
    expect(paidBucket('POST', '/api/doc/doc_1/broll/candidates')).toBe('ai');
    expect(paidBucket('POST', '/api/lipsync/jobs')).toBe('ai');
    expect(paidBucket('GET', '/api/new-project')).toBeNull();
    expect(paidBucket('POST', '/api/doc/doc_1/still')).toBeNull();
    expect(paidBucket('POST', '/api/doc/doc_1/undo')).toBeNull();
    expect(paidBucket('POST', '/api/render')).toBeNull();
  });
});

const dataDir = mkdtempSync(join(tmpdir(), 'maicut-rate-'));
let server: Server;
let base = '';

beforeAll(async () => {
  process.env.MAICUT_DATA = dataDir;
  process.env.RENDER_DISABLED = '1';
  __resetStore();
  server = createApiServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(async () => {
  delete process.env.MAICUT_RATE_LIMIT_RPM;
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(dataDir, { recursive: true, force: true });
  delete process.env.MAICUT_DATA;
});

describe('限速 HTTP 行为', () => {
  it('付费接口第 3 次 → 429 + Retry-After；普通接口不受影响', async () => {
    process.env.MAICUT_RATE_LIMIT_RPM = '2';
    __resetRateLimit();
    try {
      const one = await fetch(`${base}/api/doc/nope/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const two = await fetch(`${base}/api/doc/nope/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const three = await fetch(`${base}/api/doc/nope/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      expect(one.status).toBe(404); // 未限速（文档不存在）
      expect(two.status).toBe(404);
      expect(three.status).toBe(429);
      expect(await three.json()).toMatchObject({ code: 'RATE_LIMITED' });
      expect(Number(three.headers.get('retry-after'))).toBeGreaterThan(0);
      expect(three.headers.get('x-ratelimit-limit')).toBe('2');

      // 普通接口不占桶：连打 5 次还是 400（无效文档），不是 429
      for (let i = 0; i < 5; i++) {
        const r = await fetch(`${base}/api/doc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        expect(r.status).toBe(400);
      }
    } finally {
      delete process.env.MAICUT_RATE_LIMIT_RPM;
    }
  });
});
