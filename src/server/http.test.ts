import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApiServer } from './http.js';
import { __resetStore } from './store.js';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dataDir = mkdtempSync(join(tmpdir(), 'maicut-http-'));

const sample = (): any => ({
  version: '1.0',
  source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [
    { id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'i2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
  ],
});

let server: Server;
let base = '';

beforeAll(async () => {
  process.env.RENDER_DISABLED = '1';
  process.env.MAICUT_DATA = dataDir;
  __resetStore();
  server = createApiServer();
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  const addr = server.address() as any;
  base = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(dataDir, { recursive: true, force: true });
});

const post = (p: string, body: unknown) =>
  fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const patch = (p: string, body: unknown) =>
  fetch(base + p, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const violationDoc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
  ],
  assets: {},
  items: [
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '我们是行业第一' }] },
  ],
});

describe('编辑器静态页', () => {
  it('GET / 返回分镜台', async () => {
    const r = await fetch(base + '/');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('分镜台');
  });

  it('GET /app.js 可加载', async () => {
    const r = await fetch(base + '/app.js');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('loadDocs');
  });

  it('未知静态路径 404', async () => {
    expect((await fetch(base + '/nope.html')).status).toBe(404);
  });

  it('内容寻址资产可访问', async () => {
    const { putStill } = await import('../assets/store.js');
    const { src } = putStill(Buffer.from('jpeg-bytes'));
    const r = await fetch(`${base}/${src}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('image/jpeg');
  });

  it('预览静帧可访问（存在时）', async () => {
    const dir = resolve(import.meta.dirname, '../../remotion/public/still');
    if (!existsSync(dir)) return;
    const f = readdirSync(dir).find((x) => x.endsWith('.jpg'));
    if (!f) return;
    const r = await fetch(`${base}/still/${f}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('image/jpeg');
  });
});

describe('合规闸门（接口层）', () => {
  it('compliance 端点返回体检', async () => {
    const c: any = await (await post('/api/doc', { doc: violationDoc() })).json();
    const r = await fetch(`${base}/api/doc/${c.id}/compliance`);
    const j: any = await r.json();
    expect(j.blocked).toBe(true);
    expect(j.blockCount).toBeGreaterThan(0);
  });

  it('创建时返回合规摘要', async () => {
    const r = await post('/api/doc', { doc: sample() });
    const j: any = await r.json();
    expect(j.compliance).toBeTruthy();
    expect(j.compliance.blocked).toBe(false);
    const list: any = await (await fetch(`${base}/api/docs`)).json();
    expect(list.docs[0]).toHaveProperty('shots');
  });

  it('渲染前拦截违规词（422）', async () => {
    const c: any = await (await post('/api/doc', { doc: violationDoc() })).json();
    const r = await post('/api/render', { docId: c.id });
    expect(r.status).toBe(422);
    const j: any = await r.json();
    expect(j.code).toBe('COMPLIANCE_BLOCK');
    expect(j.hits[0].word).toBe('第一');
  });

  it('force=true 可强制渲染', async () => {
    const c: any = await (await post('/api/doc', { doc: violationDoc() })).json();
    const r = await post('/api/render', { docId: c.id, force: true });
    expect(r.status).toBe(202);
  });

  it('PATCH 返回合规状态', async () => {
    const c: any = await (await post('/api/doc', { doc: sample() })).json();
    const idx = c.doc.items.findIndex((x: any) => x.id === 'i1');
    const r = await patch(`/api/doc/${c.id}`, {
      baseVersion: c.version,
      ops: [{ op: 'replace', path: `/items/${idx}/params/lines/0/text`, value: '全网最好' }],
    });
    const j: any = await r.json();
    expect(j.compliance.blocked).toBe(true);
    expect(j.compliance.blockCount).toBeGreaterThan(0);
  });
});

describe('时间轴命令', () => {
  const mk = async () => (await (await post('/api/doc', { doc: sample() })).json()) as any;

  it('切开：版本+1，镜头+1', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/split`, { baseVersion: c.version, itemId: 'i1', localFrame: 30 });
    expect(r.status).toBe(200);
    const j: any = await r.json();
    expect(j.version).toBe(c.version + 1);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    expect(d.doc.items.filter((x: any) => x.type === 'composite').length).toBe(3);
  });

  it('波纹删除：删掉第一镜，后面左移', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/ripple-delete`, { baseVersion: c.version, from: 0, to: 90 });
    const j: any = await r.json();
    expect(r.status).toBe(200);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    expect(d.doc.items.filter((x: any) => x.type === 'composite').length).toBe(1);
    expect(d.doc.items.find((x: any) => x.id === 'i2').from).toBe(0);
  });

  it('插入：后续右移', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/insert`, {
      baseVersion: c.version,
      atFrame: 90,
      item: { type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind: 'bigword', params: { lines: [{ text: '新' }] } },
    });
    const j: any = await r.json();
    expect(r.status).toBe(200);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    const second = d.doc.items.find((x: any) => x.id === 'i2');
    expect(second.from).toBe(120);
  });

  it('撤销：回到上一步', async () => {
    const c = await mk();
    const r1 = await post(`/api/doc/${c.id}/split`, { baseVersion: c.version, itemId: 'i1', localFrame: 30 });
    const j1: any = await r1.json();
    const r2 = await post(`/api/doc/${c.id}/undo`, { baseVersion: j1.version });
    expect(r2.status).toBe(200);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    expect(d.doc.items.filter((x: any) => x.type === 'composite').length).toBe(2);
  });

  it('批量复制：两个镜头各复制一份', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/batch-duplicate`, { baseVersion: c.version, itemIds: ['i1', 'i2'] });
    expect(r.status).toBe(200);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    expect(d.doc.items.filter((x: any) => x.type === 'composite').length).toBe(4);
  });

  it('批量删除：删掉第一镜，剩余左移', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/batch-delete`, {
      baseVersion: c.version,
      ranges: [{ from: 0, to: 90 }],
    });
    expect(r.status).toBe(200);
    const d: any = await (await fetch(`${base}/api/doc/${c.id}`)).json();
    const comps = d.doc.items.filter((x: any) => x.type === 'composite');
    expect(comps.length).toBe(1);
    expect(comps[0].from).toBe(0);
  });

  it('版本不对 → 409', async () => {
    const c = await mk();
    const r = await post(`/api/doc/${c.id}/split`, { baseVersion: c.version + 5, itemId: 'i1', localFrame: 30 });
    expect(r.status).toBe(409);
  });
});

describe('内存版三接口', () => {
  it('健康检查', async () => {
    const r = await fetch(base + '/health');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
  });

  it('创建 → 读取 → 版本号为 1', async () => {
    const c = await post('/api/doc', { doc: sample() });
    expect(c.status).toBe(201);
    const created = (await c.json()) as any;
    const g = await fetch(`${base}/api/doc/${created.id}`);
    const got = (await g.json()) as any;
    expect(got.version).toBe(1);
    expect(got.durationFrames).toBe(180);
    expect(Object.keys(got.fingerprints)).toHaveLength(2);
  });

  it('PATCH 成功：版本 +1，只报被改的 item 与区间', async () => {
    const created = (await (await post('/api/doc', { doc: sample() })).json()) as any;
    const r = await patch(`/api/doc/${created.id}`, {
      baseVersion: 1,
      ops: [{ op: 'set', path: '/items/1/params/lines/0/text', value: '改过' }],
    });
    expect(r.status).toBe(200);
    const out = (await r.json()) as any;
    expect(out.version).toBe(2);
    expect(out.changedItems).toEqual(['i2']);
    expect(out.affectedRanges).toEqual([{ from: 90, to: 179 }]);
    expect(out.estimatedMs).toBeGreaterThan(0);
  });

  it('PATCH 版本过期 → 409', async () => {
    const created = (await (await post('/api/doc', { doc: sample() })).json()) as any;
    const r = await patch(`/api/doc/${created.id}`, {
      baseVersion: 99,
      ops: [{ op: 'set', path: '/items/0/params/lines/0/text', value: 'x' }],
    });
    expect(r.status).toBe(409);
    expect(((await r.json()) as any).code).toBe('VERSION_CONFLICT');
  });

  it('PATCH 后校验不过 → 422，且不落盘', async () => {
    const created = (await (await post('/api/doc', { doc: sample() })).json()) as any;
    const r = await patch(`/api/doc/${created.id}`, {
      baseVersion: 1,
      ops: [{ op: 'set', path: '/items/0/track', value: 't_nope' }],
    });
    expect(r.status).toBe(422);
    const after = (await (await fetch(`${base}/api/doc/${created.id}`)).json()) as any;
    expect(after.version).toBe(1); // 未被写入
  });

  it('POST /api/render 建任务；aspect 不一致 → 400', async () => {
    const created = (await (await post('/api/doc', { doc: sample() })).json()) as any;
    const ok = await post('/api/render', { docId: created.id });
    expect(ok.status).toBe(202);
    const { jobId } = (await ok.json()) as any;
    const j = (await (await fetch(`${base}/api/jobs/${jobId}`)).json()) as any;
    expect(j.status).toBe('queued');
    expect(j.stages[0].detail).toContain('RENDER_DISABLED');

    const bad = await post('/api/render', { docId: created.id, aspect: '16:9' });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).code).toBe('ASPECT_MISMATCH');
  });
});
