import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApiServer } from './http.js';
import { __resetStore } from './store.js';

const TOKEN = 'test-token-123';
const dataDir = mkdtempSync(join(tmpdir(), 'maicut-auth-'));
let server: Server;
let base = '';

beforeAll(async () => {
  process.env.MAICUT_DATA = dataDir;
  process.env.RENDER_DISABLED = '1';
  __resetStore();
  server = createApiServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
  process.env.MAICUT_TOKEN = TOKEN;
});

afterAll(async () => {
  delete process.env.MAICUT_TOKEN;
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(dataDir, { recursive: true, force: true });
  delete process.env.MAICUT_DATA;
});

describe('MAICUT_TOKEN 访问令牌', () => {
  it('不带令牌 → 401；/health 豁免', async () => {
    const r = await fetch(`${base}/api/docs`);
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/works.html`)).status).toBe(401);
  });

  it('x-maicut-token / Authorization: Bearer 都行', async () => {
    expect((await fetch(`${base}/api/docs`, { headers: { 'x-maicut-token': TOKEN } })).status).toBe(200);
    expect((await fetch(`${base}/api/docs`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status).toBe(200);
    expect((await fetch(`${base}/api/docs`, { headers: { 'x-maicut-token': 'wrong' } })).status).toBe(401);
  });

  it('?token= 换 cookie，页面导航 302 去掉 query', async () => {
    const r = await fetch(`${base}/works.html?token=${TOKEN}`, { redirect: 'manual' });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/works.html');
    const cookie = String(r.headers.get('set-cookie') ?? '');
    expect(cookie).toContain('maicut_token=');
    expect(cookie).toContain('HttpOnly');
    // 带 cookie 回来 → 200
    const r2 = await fetch(`${base}/works.html`, { headers: { cookie: cookie.split(';')[0] } });
    expect(r2.status).toBe(200);
  });

  it('API 也可以用 ?token=；且不会 302', async () => {
    const r = await fetch(`${base}/api/docs?token=${TOKEN}`, { redirect: 'manual' });
    expect(r.status).toBe(200);
    expect(String(r.headers.get('set-cookie') ?? '')).toContain('maicut_token=');
  });

  it('不设 MAICUT_TOKEN 时行为不变（无令牌也 200）', async () => {
    delete process.env.MAICUT_TOKEN;
    try {
      expect((await fetch(`${base}/api/docs`)).status).toBe(200);
    } finally {
      process.env.MAICUT_TOKEN = TOKEN;
    }
  });
});
