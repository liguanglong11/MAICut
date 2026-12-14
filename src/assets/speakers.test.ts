import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importSpeaker, listSpeakers, removeSpeaker } from './speakers.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-spk-'));
beforeAll(() => { process.env.MAICUT_DATA = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// 1x1 的最小 MP4 头不合法，导出器只探测时长，失败即 0；这里验证导入/列表/删除链路
const dataUrl = 'data:video/mp4;base64,' + Buffer.alloc(4096, 1).toString('base64');

describe('口播素材', () => {
  it('导入 → 列表 → 删除', async () => {
    const a = await importSpeaker(dataUrl);
    expect(a.src).toMatch(/^assets\/video\//);
    const list = listSpeakers();
    expect(list.some((x) => x.name === a.name)).toBe(true);
    const ok = removeSpeaker(a.name);
    expect(ok).toBe(true);
    expect(listSpeakers().some((x) => x.name === a.name)).toBe(false);
  });

  it('文件名不合法拒绝删除', () => {
    expect(() => removeSpeaker('../x.mp4')).toThrow(/不合法/);
  });
});

describe('importSpeaker 的 SSRF 闸', () => {
  it('云元数据地址被拒', async () => {
    const { assertSafeFetchUrl } = await import('./speakers.js');
    expect(() => assertSafeFetchUrl('http://169.254.169.254/latest/meta-data')).toThrow(/内网元数据/);
    expect(() => assertSafeFetchUrl('http://metadata.google.internal/computeMetadata/v1/')).toThrow(/内网元数据/);
    expect(() => assertSafeFetchUrl('http://[fe80::1]/x')).toThrow(/内网元数据/);
    expect(() => assertSafeFetchUrl('file:///etc/passwd')).toThrow(/http/);
  });
  it('MAICUT_FETCH_ALLOW_HOSTS 设定后只放行名单内', async () => {
    const { assertSafeFetchUrl } = await import('./speakers.js');
    const env = { MAICUT_FETCH_ALLOW_HOSTS: '192.168.50.179,cdn.example.com' } as any;
    expect(() => assertSafeFetchUrl('http://192.168.50.179:8899/a.mp4', env)).not.toThrow();
    expect(() => assertSafeFetchUrl('https://cdn.example.com/a.mp4', env)).not.toThrow();
    expect(() => assertSafeFetchUrl('https://evil.example/a.mp4', env)).toThrow(/白名单/);
  });
  it('不设白名单时普通地址放行（含 127.0.0.1 素材服务）', async () => {
    const { assertSafeFetchUrl } = await import('./speakers.js');
    expect(() => assertSafeFetchUrl('http://127.0.0.1:8899/assets/x.mp4', {} as any)).not.toThrow();
    expect(() => assertSafeFetchUrl('https://example.com/a.mp4', {} as any)).not.toThrow();
  });
});
