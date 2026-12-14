import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isInside } from './static.js';
import { createApiServer } from './http.js';

describe('isInside（目录包含判断）', () => {
  it('正常子路径', () => {
    expect(isInside('/a/data/assets', '/a/data/assets/x.jpg')).toBe(true);
    expect(isInside('/a/data/assets', '/a/data/assets/sub/x.jpg')).toBe(true);
    expect(isInside('/a/data/assets', '/a/data/assets')).toBe(true);
  });
  it('同前缀兄弟目录不算（旧 startsWith 的漏洞）', () => {
    expect(isInside('/a/data/assets', '/a/data/assets_evil/x')).toBe(false);
    expect(isInside('/a/data/assets', '/a/data/assets2')).toBe(false);
    expect(isInside('/a/web', '/a/web_evil/x')).toBe(false);
  });
  it('父目录 / 绝对路径不算', () => {
    expect(isInside('/a/data/assets', '/a/data')).toBe(false);
    expect(isInside('/a/data/assets', '/a/data/assets/../docs/x.json')).toBe(false);
    expect(isInside('/a/data/assets', '/etc/passwd')).toBe(false);
  });
});

/* ── 集成：编码斜杠目录穿越必须 404 ───────────────────── */
const dataDir = mkdtempSync(join(tmpdir(), 'maicut-static-'));
let server: Server;
let base = '';

beforeAll(async () => {
  process.env.MAICUT_DATA = dataDir;
  mkdirSync(join(dataDir, 'assets/still'), { recursive: true });
  writeFileSync(join(dataDir, 'assets/still/ok.jpg'), 'OK');
  mkdirSync(join(dataDir, 'assets_evil'), { recursive: true });
  writeFileSync(join(dataDir, 'assets_evil/secret.txt'), 'TOP-SECRET');
  server = createApiServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});

afterAll(async () => {
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(dataDir, { recursive: true, force: true });
});

describe('静态资源安全', () => {
  it('正常素材仍可读', async () => {
    const r = await fetch(`${base}/assets/still/ok.jpg`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('OK');
  });

  it('`/assets/..%2fassets_evil/secret.txt` 不再泄露（修复前是 200）', async () => {
    const r = await fetch(`${base}/assets/..%2fassets_evil/secret.txt`);
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain('TOP-SECRET');
  });

  it('跨源 Origin 的请求被 403 拦掉（修复前 200 + ACAO *）', async () => {
    const r = await fetch(`${base}/api/docs`, { headers: { Origin: 'http://evil.example' } });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
    expect(r.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('同源请求仍正常', async () => {
    const r = await fetch(`${base}/api/docs`, { headers: { Origin: base } });
    expect(r.status).toBe(200);
  });

  it('响应不再带 ACAO:* ', async () => {
    const r = await fetch(`${base}/api/docs`);
    expect(r.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('JSON 请求体有上限（MAICUT_MAX_JSON_MB）', async () => {
    const prev = process.env.MAICUT_MAX_JSON_MB;
    process.env.MAICUT_MAX_JSON_MB = '1';
    try {
      const body = JSON.stringify({ script: 'x'.repeat(1_200_000) });
      const r = await fetch(`${base}/api/new-project`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      expect(r.status).toBe(413);
      expect(await r.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    } finally {
      if (prev === undefined) delete process.env.MAICUT_MAX_JSON_MB; else process.env.MAICUT_MAX_JSON_MB = prev;
    }
  });
});
