import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApiServer } from './http.js';
import { __resetStore } from './store.js';

const dataDir = mkdtempSync(join(tmpdir(), 'maicut-robust-'));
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
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(dataDir, { recursive: true, force: true });
  delete process.env.MAICUT_DATA;
});

/** 空 body 扫一遍写接口：应当是 4xx（调用方错），不能 5xx（服务端炸）。 */
describe('接口健壮性：空 body 不应 500', () => {
  const endpoints = [
    '/api/new-project', '/api/doc', '/api/render', '/api/enhance', '/api/enhance/batch',
    '/api/lipsync/jobs', '/api/avatar/jobs', '/api/mix/project', '/api/speaker-assets/import',
    '/api/batch/matrix/plan', '/api/batch/matrix/create',
  ];

  it('POST 空 JSON → 全部 4xx', async () => {
    const bad: string[] = [];
    for (const p of endpoints) {
      const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (r.status >= 500) bad.push(`${p} → ${r.status}`);
    }
    expect(bad).toEqual([]);
  });

  it('POST /api/doc 无效文档 → 400 INVALID_DOCUMENT（不是 500 INTERNAL）', async () => {
    const r = await fetch(`${base}/api/doc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ code: 'INVALID_DOCUMENT' });
  });

  it('未知路径仍是 404 JSON', async () => {
    const r = await fetch(`${base}/api/nope`);
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ code: 'NOT_FOUND' });
  });
});
