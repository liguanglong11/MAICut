import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { __resetStore, createDoc, deleteDoc, getDoc, listTrash, listVersions, purgeExpiredTrash, purgeTrash, restoreTrash } from './store.js';
import { createApiServer } from './http.js';

const dataDir = mkdtempSync(join(tmpdir(), 'maicut-trash-'));

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [{ id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } }],
});

let server: Server;
let base = '';

beforeAll(async () => {
  process.env.RENDER_DISABLED = '1';
  process.env.MAICUT_DATA = dataDir;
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

describe('回收站（store）', () => {
  it('删除进回收站、可原样恢复（含历史版本）', () => {
    __resetStore();
    const e = createDoc(doc());
    const id = e.id;
    expect(listVersions(id)).toEqual([1]);
    expect(deleteDoc(id)).toBe(true);
    expect(getDoc(id)).toBeUndefined();
    expect(listTrash().some((t) => t.id === id)).toBe(true);

    const item = listTrash().find((t) => t.id === id)!;
    const r = restoreTrash(item.trashId);
    expect(r).toEqual({ id, renamed: false });
    expect(getDoc(id)?.version).toBe(1);
    expect(listVersions(id)).toContain(1); // 历史也回来了
    expect(listTrash().some((t) => t.trashId === item.trashId)).toBe(false); // 回收站条目已清
  });

  it('原 id 被占用时恢复分配新 id', () => {
    __resetStore();
    const e = createDoc(doc());
    const id = e.id;
    deleteDoc(id);
    const item = listTrash().find((t) => t.id === id)!;
    // 模拟有人手动占用了原 id 文件
    mkdirSync(join(dataDir, 'docs'), { recursive: true });
    writeFileSync(join(dataDir, 'docs', `${id}.json`), JSON.stringify({ ...e, name: '占位' }));
    __resetStore();
    const r = restoreTrash(item.trashId);
    expect(r?.renamed).toBe(true);
    expect(r?.id).not.toBe(id);
    expect(getDoc(r!.id)?.name).toContain('已恢复');
  });

  it('{trash:false} 直接删除不进回收站（临时文档用）', () => {
    __resetStore();
    const e = createDoc(doc());
    const before = listTrash().length;
    deleteDoc(e.id, { trash: false });
    expect(listTrash().length).toBe(before);
  });

  it('过期条目按 TTL 自动清理（MAICUT_TRASH_KEEP_DAYS，默认 30 天）', () => {
    __resetStore();
    const e = createDoc(doc());
    deleteDoc(e.id);
    const item = listTrash().find((t) => t.id === e.id)!;
    const metaFile = join(dataDir, 'trash', item.trashId, 'meta.json');
    const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
    meta.deletedAt = new Date(Date.now() - 40 * 86400_000).toISOString();
    writeFileSync(metaFile, JSON.stringify(meta));
    expect(purgeExpiredTrash(30)).toBeGreaterThanOrEqual(1);
    expect(listTrash().some((t) => t.trashId === item.trashId)).toBe(false);
  });

  it('purgeTrash 彻底删除；不存在的 id 返回 false', () => {
    __resetStore();
    const e = createDoc(doc());
    deleteDoc(e.id);
    const item = listTrash().find((t) => t.id === e.id)!;
    expect(purgeTrash(item.trashId)).toBe(true);
    expect(listTrash().some((t) => t.trashId === item.trashId)).toBe(false);
    expect(purgeTrash('nope-1')).toBe(false);
    expect(restoreTrash('../../../etc')).toBeNull(); // 路径注入被拒
  });
});

describe('回收站（HTTP）', () => {
  it('DELETE → GET /api/trash → restore → 文档回来 → 彻底删', async () => {
    __resetStore();
    const created = await (await fetch(`${base}/api/doc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc: doc() }) })).json();
    const id = created.id;

    const del = await fetch(`${base}/api/doc/${id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await del.json()).toMatchObject({ deleted: id, restorable: true });

    const trash = await (await fetch(`${base}/api/trash`)).json();
    const item = trash.items.find((t: any) => t.id === id);
    expect(item).toBeTruthy();
    expect(item.shots).toBe(1);

    const restore = await fetch(`${base}/api/trash/${item.trashId}/restore`, { method: 'POST' });
    expect(restore.status).toBe(200);
    expect((await restore.json()).id).toBe(id);
    expect((await fetch(`${base}/api/doc/${id}`)).status).toBe(200);

    // 再删一次 → 彻底删
    await fetch(`${base}/api/doc/${id}`, { method: 'DELETE' });
    const t2 = (await (await fetch(`${base}/api/trash`)).json()).items.find((t: any) => t.id === id);
    const purge = await fetch(`${base}/api/trash/${t2.trashId}`, { method: 'DELETE' });
    expect(purge.status).toBe(200);
    expect((await (await fetch(`${base}/api/trash`)).json()).items.some((t: any) => t.id === id)).toBe(false);
  });

  it('回收站端点不会穿越目录', async () => {
    const r = await fetch(`${base}/api/trash/..%2f..%2fetc/restore`, { method: 'POST' });
    expect([404, 400]).toContain(r.status);
  });
});
