import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApiServer } from './http.js';
import { __resetStore } from './store.js';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildVideoDocument } from '../ingest/video.js';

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
  it('GET / 返回首页，/?doc= 返回 v49 分镜控台', async () => {
    const home = await fetch(base + '/');
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('创作视频');
    const r = await fetch(base + '/?doc=doc_1');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('分镜控台');
    expect(html).toContain('这一镜');
    for (const id of ['vKind', 'vSub', 'vWave', 'vTracks', 'vMatThumb', 'vTl', 'vLookExp', 'vMaskShape', 'vFont', 'vCardLayout', 'vCardMotion', 'renderBtn', 'docSelect']) {
      expect(html).toContain(`id="${id}"`);
    }
    for (const id of ['jyBtn', 'fcpBtn', 'srtBtn', 'transBtn', 'renameProjBtn', 'delProjBtn', 'noCap', 'chatInput', 'chatSend', 'chatLog', 'chatPreview', 'avatarAssetId', 'avatarConsent', 'avatarPlanBtn', 'avatarGenBtn', 'avatarStatus', 'newAvatarFields', 'newAvatarSrc', 'newAvatarFile', 'newAvatarConsent', 'newAvatarMax', 'renderQuality', 'newEnhanceAudio', 'newEnhanceStabilize', 'enhanceBtn', 'enhanceModal', 'enhanceClose', 'enhanceAssets', 'enhanceGo', 'enhanceStatus', 'enhanceMode', 'enhDenoise', 'enhLoudnorm', 'enhStabilize', 'enhSharpen', 'enhGate', 'enhDeesser', 'enhEq', 'enhanceCancel', 'audioSplitBtn', 'audioDelBtn', 'audioDupBtn', 'lcutBtn']) {
      expect(html).toContain(`id="${id}"`);
    }
  });

  it('GET /new.html 返回新建流程', async () => {
    const r = await fetch(base + '/new.html');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('怎么开始');
    expect(html).toContain('创建文案生成视频');
    expect(html).toContain('我有口播视频');
    expect(html).toContain('newAvatarSrc');
    expect(html).toContain('newAvatarConsent');
    expect(html).toContain('speakerDetect');
    expect(html).toContain('avatarProvider');
    expect(html).toContain('brollMin');
    expect(html).toContain('brollMax');
    expect(html).toContain('audioFile');
  });
  it('GET /render.html 与 /done.html 返回出片页', async () => {
    for (const p of ['/render.html?doc=doc_1', '/done.html?job=x']) {
      const r = await fetch(base + p);
      expect(r.status).toBe(200);
      const html = await r.text();
      expect(html).toContain('MAICut');
    }
  });
  it('GET /settings.html 返回设置页', async () => {
    const r = await fetch(base + '/settings.html');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('系统状态');
    expect(html).toContain('defAspect');
    expect(html).toContain('defQuality');
  });
  it('素材上传与作品批量删除入口存在', async () => {
    const m = await fetch(base + '/materials.html');
    expect(await m.text()).toContain('id="assetGo"');
    const w = await fetch(base + '/works.html');
    const wh = await w.text();
    expect(wh).toContain('id="batchDel"');
    expect(wh).toContain('id="batchCopy"');
  });
  it('GET /lipsync.html 返回数字人任务页', async () => {
    const r = await fetch(base + '/lipsync.html');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('数字人任务');
    expect(html).toContain('口型任务');
  });
  it('GET /mix.html 返回视频混剪页', async () => {
    const r = await fetch(base + '/mix.html');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('视频混剪');
    expect(html).toContain('剪辑序列');
  });
  it('GET /library.html 返回拆片助手', async () => {
    const r = await fetch(base + '/library.html');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('拆片助手');
  });
  it('GET /app.js 可加载', async () => {
    const r = await fetch(base + '/app.js');
    expect(r.status).toBe(200);
    const js = await r.text();
    expect(js).toContain('loadDocs');
    expect(js).toContain('renderTranscript');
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

describe('口播视频导入接口', () => {
  let srv: Server;
  let b2 = '';
  let seen: any = null;
  const fakeIngest = async (input: any) => {
    seen = {
      filename: input.filename,
      title: input.title,
      aspect: input.aspect,
      bytes: readFileSync(input.file).toString(),
      fileExists: existsSync(input.file),
    };
    return {
      entry: { id: 'doc_99', version: 1, name: input.title ?? 'upload', doc: { project: { aspect: '9:16' } } },
      sentences: 3,
      probe: { durationSec: 12.5, width: 1080, height: 1920, fps: 30, rotation: 0, hasAudio: true },
      stats: { asrMs: 120, totalMs: 300, chars: 42 },
    } as any;
  };

  beforeAll(async () => {
    srv = createApiServer({ ingestVideo: fakeIngest as any });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
    const addr = srv.address() as any;
    b2 = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((ok) => srv.close(() => ok()));
  });

  it('二进制上传 → 201，参数与文件内容透传', async () => {
    const r = await fetch(`${b2}/api/ingest/video?filename=talk.mp4&title=${encodeURIComponent('我的口播')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: Buffer.from('fake-video-bytes'),
    });
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body).toMatchObject({ id: 'doc_99', sentences: 3, durationSec: 12.5, aspect: '9:16', asrMs: 120 });
    expect(seen).toMatchObject({ filename: 'talk.mp4', title: '我的口播', fileExists: true });
    expect(seen.bytes).toBe('fake-video-bytes');
  });

  it('空 body → 400', async () => {
    const r = await fetch(`${b2}/api/ingest/video?filename=x.mp4`, { method: 'POST' });
    expect(r.status).toBe(400);
    expect((await r.json()).code).toBe('EMPTY_UPLOAD');
  });

  it('导入失败 → 原片信息透出、可重试', async () => {
    const s = createApiServer({
      ingestVideo: (async () => {
        throw Object.assign(new Error('ASR 失败：超时（原片已保留，可重试）'), {
          code: 'ASR_FAILED', http: 422, original: { assetId: 'src_x', src: 'assets/upload/x.mp4' },
        });
      }) as any,
    });
    await new Promise<void>((ok) => s.listen(0, '127.0.0.1', () => ok()));
    const addr = s.address() as any;
    try {
      const r = await fetch(`http://127.0.0.1:${addr.port}/api/ingest/video?filename=x.mp4`, { method: 'POST', body: Buffer.from('x') });
      expect(r.status).toBe(422);
      const body = await r.json();
      expect(body.code).toBe('ASR_FAILED');
      expect(body.original.assetId).toBe('src_x');
    } finally {
      await new Promise<void>((ok) => s.close(() => ok()));
    }
  });
});

describe('转写编辑命令', () => {
  const makeTranscriptDoc = () => buildVideoDocument(
    [
      { w: '甲', from: 0, to: 0.5 }, { w: '乙', from: 0.5, to: 1 }, { w: '丙', from: 1, to: 1.5 }, { w: '丁', from: 1.5, to: 2 },
      { w: '戊', from: 3, to: 3.5 }, { w: '己', from: 3.5, to: 4 },
    ],
    {
      assetId: 'src_t', assetSrc: 'assets/upload/t.mp4', assetHash: 't1234567',
      voAssetId: 'vo_t', voSrc: 'assets/vo/t.wav', voHash: 'v1234567',
      durationSec: 5, width: 1080, height: 1920,
    },
  );

  it('删句 → 波纹删除整束，undo 恢复', async () => {
    const c = await post('/api/doc', { doc: makeTranscriptDoc() });
    const created = await c.json();
    const id = created.id;
    const shots = (created.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);

    const r = await post(`/api/doc/${id}/delete-sentence`, { baseVersion: 1, shotId: shots[0].id });
    expect(r.status).toBe(200);
    const rb = await r.json();
    expect(rb.version).toBe(2);
    const after = await (await fetch(`${base}/api/doc/${id}`)).json();
    expect((after.doc.items as any[]).filter((i: any) => i.type === 'composite')).toHaveLength(1);

    const u = await post(`/api/doc/${id}/undo`, { baseVersion: 2 });
    expect(u.status).toBe(200);
    const back = await (await fetch(`${base}/api/doc/${id}`)).json();
    expect((back.doc.items as any[]).filter((i: any) => i.type === 'composite')).toHaveLength(2);
  });

  it('删词 → 切成两镜且字幕同步；改字清 words', async () => {
    const c = await post('/api/doc', { doc: makeTranscriptDoc() });
    const created = await c.json();
    const id = created.id;
    const shot = (created.doc.items as any[]).find((i) => i.type === 'composite' && i.from === 0);

    const r = await post(`/api/doc/${id}/delete-word`, { baseVersion: 1, shotId: shot.id, wordIndex: 1 });
    expect(r.status).toBe(200);
    let doc = (await (await fetch(`${base}/api/doc/${id}`)).json()).doc;
    const caps = (doc.items as any[]).filter((i) => i.type === 'caption').sort((a, b) => a.from - b.from);
    expect(caps.map((x) => x.cues[0].text)).toEqual(['甲', '丙丁', '戊己']);

    const r2 = await post(`/api/doc/${id}/update-transcript-text`, { baseVersion: 2, shotId: shot.id, text: '改过的句子' });
    expect(r2.status).toBe(200);
    doc = (await (await fetch(`${base}/api/doc/${id}`)).json()).doc;
    const cap = (doc.items as any[]).find((i) => i.id === caps[0].id);
    expect(cap.cues[0].text).toBe('改过的句子');
    expect(cap.cues[0].words).toBeUndefined();
  });

  it('wordIndex 越界 → 400', async () => {
    const c = await post('/api/doc', { doc: makeTranscriptDoc() });
    const created = await c.json();
    const shot = (created.doc.items as any[]).find((i) => i.type === 'composite' && i.from === 0);
    const r = await post(`/api/doc/${created.id}/delete-word`, { baseVersion: 1, shotId: shot.id, wordIndex: 99 });
    expect(r.status).toBe(400);
  });
});

describe('剪映导出警告', () => {
  it('无缓存/无素材时导出仍成功，警告走响应头', async () => {
    const c = await post('/api/doc', { doc: sample() });
    const created = await c.json();
    const r = await fetch(`${base}/api/doc/${created.id}/export/jianying`, { method: 'POST' });
    expect(r.status).toBe(200);
    const stats = JSON.parse(r.headers.get('X-Draft-Stats') ?? '{}');
    expect(stats.materialShots).toBe(0);
    const warns = JSON.parse(decodeURIComponent(r.headers.get('X-Draft-Warnings') ?? '[]'));
    expect(warns.length).toBeGreaterThan(0);
  });
});

describe('FCP7 XML 导出', () => {
  it('返回 xmeml，无缓存时带警告头', async () => {
    const c = await post('/api/doc', { doc: sample() });
    const created = await c.json();
    const r = await fetch(`${base}/api/doc/${created.id}/export/fcp7`, { method: 'POST' });
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('application/xml');
    const xml = await r.text();
    expect(xml).toContain('<xmeml version="5">');
    expect(xml).toContain('<sequence');
    const stats = JSON.parse(r.headers.get('X-Export-Stats') ?? '{}');
    expect(stats.videoClips).toBe(0);
    const warns = JSON.parse(decodeURIComponent(r.headers.get('X-Export-Warnings') ?? '[]'));
    expect(warns.length).toBeGreaterThan(0);
  });
});

describe('P6 对话式编辑接口', () => {
  const makeDoc = () => buildVideoDocument(
    [
      { w: '甲', from: 0, to: 0.5 }, { w: '乙', from: 0.5, to: 1 },
      { w: '丙', from: 2, to: 2.5 }, { w: '丁', from: 2.5, to: 3 },
    ],
    {
      assetId: 'src_c', assetSrc: 'assets/upload/c.mp4', assetHash: 'c1234567',
      voAssetId: 'vo_c', voSrc: 'assets/vo/c.wav', voHash: 'v1234567',
      durationSec: 4, width: 1080, height: 1920,
    },
  );

  it('dry-run 预览不落盘；确认后版本 +1，可撤销', async () => {
    const c = await post('/api/doc', { doc: makeDoc() });
    const created = await c.json();
    const id = created.id;

    const pv = await post(`/api/doc/${id}/chat`, { message: '删除第1镜', baseVersion: 1, llm: false });
    expect(pv.status).toBe(200);
    const pvb = await pv.json();
    expect(pvb.needsConfirm).toBe(true);
    expect(pvb.intent.action).toBe('delete_shot');
    expect(pvb.preview.ranges.length).toBeGreaterThan(0);

    const before = await (await fetch(`${base}/api/doc/${id}`)).json();
    expect((before.doc.items as any[]).filter((i: any) => i.type === 'composite')).toHaveLength(2);

    const ap = await post(`/api/doc/${id}/chat/apply`, { baseVersion: 1, intent: pvb.intent });
    expect(ap.status).toBe(200);
    const apb = await ap.json();
    expect(apb.version).toBe(2);
    const after = await (await fetch(`${base}/api/doc/${id}`)).json();
    expect((after.doc.items as any[]).filter((i: any) => i.type === 'composite')).toHaveLength(1);
    expect(after.doc.meta.lastEditSource).toBe('chat');

    // 对话里撤销
    const up = await post(`/api/doc/${id}/chat`, { message: '撤销', baseVersion: 2, llm: false });
    const upb = await up.json();
    const ua = await post(`/api/doc/${id}/chat/apply`, { baseVersion: 2, intent: upb.intent });
    expect(ua.status).toBe(200);
    const back = await (await fetch(`${base}/api/doc/${id}`)).json();
    expect((back.doc.items as any[]).filter((i: any) => i.type === 'composite')).toHaveLength(2);
  });

  it('听不懂时返回 clarify，不落盘', async () => {
    const c = await post('/api/doc', { doc: makeDoc() });
    const created = await c.json();
    const r = await post(`/api/doc/${created.id}/chat`, { message: '随便弄好看一点', baseVersion: 1, llm: false });
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.clarify).toBe(true);
    expect(b.needsConfirm).toBe(false);
  });

  it('越权 intent 被拒绝', async () => {
    const c = await post('/api/doc', { doc: makeDoc() });
    const created = await c.json();
    const r = await post(`/api/doc/${created.id}/chat/apply`, { baseVersion: 1, intent: { action: 'rm -rf' } });
    expect(r.status).toBe(400);
    expect((await r.json()).code).toBe('BAD_INTENT');
  });

  it('对话出片受合规闸门拦截', async () => {
    const c = await post('/api/doc', { doc: violationDoc() });
    const created = await c.json();
    const pv = await post(`/api/doc/${created.id}/chat`, { message: '出片', baseVersion: 1, llm: false });
    const pvb = await pv.json();
    expect(pvb.intent.action).toBe('render');
    const ap = await post(`/api/doc/${created.id}/chat/apply`, { baseVersion: 1, intent: pvb.intent });
    expect(ap.status).toBe(422);
    expect((await ap.json()).code).toBe('COMPLIANCE_BLOCK');
  });

  it('预览后版本变了 → apply 409', async () => {
    const c = await post('/api/doc', { doc: makeDoc() });
    const created = await c.json();
    const r = await post(`/api/doc/${created.id}/chat/apply`, { baseVersion: 99, intent: { action: 'undo' } });
    expect(r.status).toBe(409);
  });
});

describe('P4 音频轨 / 新转场', () => {
  const makeDoc = () => buildVideoDocument(
    [
      { w: '甲', from: 0, to: 0.5 }, { w: '乙', from: 0.5, to: 1 },
      { w: '丙', from: 2, to: 2.5 }, { w: '丁', from: 2.5, to: 3 },
    ],
    {
      assetId: 'src_a', assetSrc: 'assets/upload/a.mp4', assetHash: 'a1234567',
      voAssetId: 'vo_a', voSrc: 'assets/vo/a.wav', voHash: 'v1234567',
      durationSec: 4, width: 1080, height: 1920,
    },
  );

  it('切音频 → 删音频 → 复制音频 → L-cut，全部走版本', async () => {
    const c = await post('/api/doc', { doc: makeDoc() });
    const created = await c.json();
    const id = created.id;
    const audio = (created.doc.items as any[]).filter((i) => i.type === 'audio' && i.track === 't_voice').sort((a, b) => a.from - b.from);

    let r = await post(`/api/doc/${id}/split-audio`, { baseVersion: 1, itemId: audio[0].id, localFrame: 15 });
    expect(r.status).toBe(200);
    let doc = (await (await fetch(`${base}/api/doc/${id}`)).json()).doc;
    expect((doc.items as any[]).filter((i: any) => i.type === 'audio' && i.track === 't_voice')).toHaveLength(3);

    const first = (doc.items as any[]).filter((i: any) => i.type === 'audio' && i.track === 't_voice').sort((a, b) => a.from - b.from)[0];
    r = await post(`/api/doc/${id}/delete-audio`, { baseVersion: 2, itemId: first.id });
    expect(r.status).toBe(200);
    doc = (await (await fetch(`${base}/api/doc/${id}`)).json()).doc;
    expect((doc.items as any[]).filter((i: any) => i.type === 'audio' && i.track === 't_voice')).toHaveLength(2);

    const voice = (doc.items as any[]).find((i: any) => i.type === 'audio' && i.track === 't_voice');
    r = await post(`/api/doc/${id}/duplicate-audio`, { baseVersion: 3, itemId: voice.id });
    expect(r.status).toBe(200);
    doc = (await (await fetch(`${base}/api/doc/${id}`)).json()).doc;
    expect((doc.items as any[]).filter((i: any) => i.type === 'audio' && i.track === 't_voice')).toHaveLength(3);

    r = await post(`/api/doc/${id}/apply-lcut`, { baseVersion: 4, lcut: 0.3 });
    expect(r.status).toBe(200);
    expect((await r.json()).version).toBe(5);
  });

  it('set-transition 接受 P4 新类型 pinwheel', async () => {
    const c = await post('/api/doc', { doc: sample() });
    const created = await c.json();
    const r = await post(`/api/doc/${created.id}/set-transition`, { baseVersion: 1, itemId: 'i2', type: 'pinwheel', dur: 0.2 });
    expect(r.status).toBe(200);
    const doc = (await (await fetch(`${base}/api/doc/${created.id}`)).json()).doc;
    expect((doc.items as any[]).find((i: any) => i.id === 'i2').transitionIn.type).toBe('pinwheel');
  });
});

describe('P10 数字人/口型接口', () => {
  let srv: Server;
  let b = '';
  const job: any = { id: 'ls_1', status: 'processing', provider: 'fallback', consentId: 'c1', progress: 0.5, costUsd: 0, estimateUsd: 0, fallback: true, warnings: [], createdAt: new Date().toISOString() };

  beforeAll(async () => {
    srv = createApiServer({
      lipsync: {
        create: (() => job) as any,
        get: ((id: string) => (id === 'ls_1' ? job : undefined)) as any,
        list: (() => [job]) as any,
        cancel: ((id: string) => id === 'ls_1') as any,
      },
    });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
    b = `http://127.0.0.1:${(srv.address() as any).port}`;
  });
  afterAll(async () => { await new Promise<void>((ok) => srv.close(() => ok())); });

  it('列出供应商 + 缺 consent 422 + 创建/查询/取消', async () => {
    expect((await (await fetch(`${b}/api/lipsync/providers`)).json()).providers.some((p: any) => p.id === 'fallback')).toBe(true);

    let r = await fetch(`${b}/api/lipsync/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: 'x.png', audio: 'x.wav' }) });
    expect(r.status).toBe(422);
    expect((await r.json()).code).toBe('CONSENT_REQUIRED');

    r = await fetch(`${b}/api/lipsync/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: 'x.png', audio: 'x.wav', consentId: 'c1' }) });
    expect(r.status).toBe(202);
    expect((await r.json()).job.id).toBe('ls_1');
    expect((await (await fetch(`${b}/api/lipsync/jobs/ls_1`)).json()).status).toBe('processing');
    expect((await fetch(`${b}/api/lipsync/jobs/ls_1`, { method: 'DELETE' })).status).toBe(200);
  });
});

describe('P10 选择性口型模板', () => {
  const avatarDoc = (): any => ({
    version: '1.0', source: { type: 'avatar' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
    tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_voice', type: 'audio', z: 0 }],
    assets: {
      av: { id: 'av', hash: 'av123456', type: 'video', durationSec: 30, url: 'assets/video/x.mp4', provenance: { source: 'avatar', aiGenerated: false } },
      vo: { id: 'vo', hash: 'vo123456', type: 'audio', durationSec: 30, url: 'assets/vo/v.wav', provenance: { source: 'upload', aiGenerated: false } },
    },
    items: [0, 1, 2].flatMap((i) => [
      { id: `s${i}`, type: 'composite', track: 't_video', from: i * 150, durationInFrames: 150, kind: 'talking', params: { src: 'assets/video/x.mp4' } },
      { id: `a${i}`, type: 'audio', track: 't_voice', from: i * 150, durationInFrames: 150, assetId: 'vo', src: 'assets/vo/v.wav', trimIn: i * 5 },
    ]),
  });

  it('plan 持久化片头/片尾 lipSync 标记并返回预估', async () => {
    const c = await post('/api/doc', { doc: avatarDoc() });
    const created = await c.json();
    const r = await post(`/api/doc/${created.id}/avatar/plan`, { baseVersion: 1, assetId: 'av', consentId: 'c1', mode: 'head-tail', headCount: 1, tailCount: 1, maxLipSyncSec: 20 });
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.version).toBe(2);
    expect(b.changed).toEqual(['s0', 's2']);
    expect(b.plan.filter((x: any) => x.selected)).toHaveLength(2);
    expect(b.estimateCostUsd).toBeGreaterThan(0);
    const doc = (await (await fetch(`${base}/api/doc/${created.id}`)).json()).doc;
    expect((doc.items as any[]).find((i: any) => i.id === 's0').params.lipSync).toBe(true);
    expect((doc.items as any[]).find((i: any) => i.id === 's1').params.lipSync).toBe(false);
  });

  it('缺授权/资产时 422', async () => {
    const c = await post('/api/doc', { doc: avatarDoc() });
    const created = await c.json();
    expect((await post(`/api/doc/${created.id}/avatar/plan`, { baseVersion: 1, assetId: 'av' })).status).toBe(422);
    expect((await post(`/api/doc/${created.id}/avatar/plan`, { baseVersion: 1, assetId: 'nope', consentId: 'c1' })).status).toBe(422);
  });

  it('generate 启动异步任务；GET 查询 job', async () => {
    const job = { id: 'av_job1', docId: 'doc_x', status: 'processing', progress: 0, generated: 0, failed: 0, costUsd: 0, warnings: [], createdAt: new Date().toISOString() };
    const s = createApiServer({ avatar: { start: (() => job) as any, get: ((id: string) => (id === 'av_job1' ? job : undefined)) as any, list: (() => [job]) as any, cancel: (() => true) as any } });
    await new Promise<void>((ok) => s.listen(0, '127.0.0.1', () => ok()));
    const b = `http://127.0.0.1:${(s.address() as any).port}`;
    try {
      const c = await post('/api/doc', { doc: { ...avatarDoc(), items: (avatarDoc().items as any[]).map((i: any, idx: number) => idx === 0 ? { ...i, params: { ...i.params, lipSync: true } } : i) } });
      const created = await c.json();
      const r = await fetch(`${b}/api/doc/${created.id}/avatar/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseVersion: 1 }) });
      expect(r.status).toBe(202);
      expect((await r.json()).job.id).toBe('av_job1');
      expect((await (await fetch(`${b}/api/avatar/jobs/av_job1`)).json()).id).toBe('av_job1');
    } finally {
      await new Promise<void>((ok) => s.close(() => ok()));
    }
  });
});


describe('素材库', () => {
  it('列出图片/视频；上传图片入库后可见', async () => {
    mkdirSync(join(dataDir, 'assets/still'), { recursive: true });
    writeFileSync(join(dataDir, 'assets/still/existing.jpg'), Buffer.from('img'));
    let r = await fetch(`${base}/api/assets?kind=image,video`);
    let b = await r.json();
    expect(b.assets.some((a: any) => a.url === 'assets/still/existing.jpg')).toBe(true);

    r = await fetch(`${base}/api/assets?filename=up.png&kind=image`, { method: 'POST', body: Buffer.from('new-image') });
    expect(r.status).toBe(201);
    const up = await r.json();
    expect(up.url).toMatch(/^assets\/still\//);

    b = await (await fetch(`${base}/api/assets?kind=image`)).json();
    expect(b.assets.some((a: any) => a.url === up.url)).toBe(true);
  });
});


describe('部署自检', () => {
  it('GET /api/system 返回机器能力与 checks', async () => {
    const r = await fetch(`${base}/api/system`);
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.cpu.cores).toBeGreaterThan(0);
    expect(Array.isArray(b.checks)).toBe(true);
    expect(b.checks.some((c: any) => c.name === 'ffmpeg')).toBe(true);
    expect(b.dataDir).toContain('maicut-http-');
  });
});
