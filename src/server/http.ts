/**
 * 内存版 HTTP 服务（P1-1）
 *
 * GET    /health
 * GET    /api/doc/:id
 * POST   /api/doc            （建文档，便于联调）
 * PATCH  /api/doc/:id        {baseVersion, ops[]}
 * POST   /api/render         {docId, version?, aspect?, quality?}
 * GET    /api/jobs/:id
 * GET    /api/docs
 *
 * 出片暂未接渲染管线：job 停在 queued 并带 note（P1-2 接 ASR/排镜/渲染）。
 */
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createDoc, deleteDoc, getDoc, listDocs, listVersions, patchDoc, renameDoc, fingerprintsOf, type Entry } from './store.js';
import { checkDocument } from '../compliance/gate.js';
import { validateDocument } from '../schema/document.js';
import { resolve } from 'node:path';
import { serveWeb } from './static.js';
import { batchDelete, batchDuplicate, duplicateShot, insertItem, reorderShots, rippleDelete, splitAt } from '../timeline/edit.js';
import { replaceDoc, undoDoc, getVersionDoc, restoreVersion } from './store.js';
import { addTemplate } from '../templates/title.js';
import { TEMPLATES, applyTemplate } from '../templates/library.js';
import { changeKind } from '../timeline/kind.js';
import { addTransitionSfx } from '../timeline/transition-sfx.js';
import { addBgm, ensureBgmFile, getMusicCatalog } from '../audio/bgm.js';
import { TRANSITION_TYPES, setTransition } from '../timeline/transition.js';
import { applyJCut } from '../timeline/audio-cuts.js';
import { moveItem } from '../timeline/move.js';
import { renderDocStill } from './still.js';
import { computeWaveform } from '../render/waveform.js';
import { toSrt } from '../text/captions.js';
import { findCueAt, setBilingualBatch, setCueBilingual } from '../text/bilingual.js';
import { applySentenceStyles } from '../text/styles.js';
import { applyHighlights } from '../text/highlight.js';
import { setKaraoke } from '../text/karaoke.js';
import { applyCaptionAnimation } from '../text/animation.js';
import { translateBatch } from '../text/translate.js';
import { createProject } from '../pipeline/new-project.js';
import { exportJianying } from '../export/draft.js';
import { importSpeaker, listSpeakers, removeSpeaker } from '../assets/speakers.js';

import type { RenderJob } from './render.js';
import { cancelJob, enqueueRender, getJob, jobFile, listJobs } from './render.js';
let jobSeq = 0;

function json(res: ServerResponse, code: number, body: unknown) {
  const s = JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(s),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(s);
}

async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('bad json'), { code: 'BAD_JSON', http: 400 });
  }
}

function shape(e: Entry) {
  return {
    id: e.id,
    version: e.version,
    doc: e.doc,
    fingerprints: fingerprintsOf(e.id),
    durationFrames: (e.doc.items as any[]).reduce((a, it) => Math.max(a, it.from + it.durationInFrames), 0),
  };
}

export function createApiServer() {
  return createHttpServer(async (req, res) => {
    if (req.method === 'OPTIONS') return json(res, 204, {});
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;

    try {
      // 我们的编辑器页面（同源托管，避免 CORS）
      if (serveWeb(req, res, path)) return;

      if (path === '/health') return json(res, 200, { ok: true });

      if (path === '/api/docs' && req.method === 'GET') return json(res, 200, { docs: listDocs() });

      if (path === '/api/new-project' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const { entry, sentences } = await createProject({
            aspect: body.aspect === '16:9' ? '16:9' : '9:16',
            script: String(body.script ?? ''),
            voice: typeof body.voice === 'string' ? body.voice : undefined,
            style: body.style === 'talking' ? 'talking' : body.style === 'pip' ? 'pip' : 'cards',
            broll: body.broll === true,
            brollInterval: body.brollInterval != null ? Number(body.brollInterval) : undefined,
            brollMinSec: body.brollMinSec != null ? Number(body.brollMinSec) : undefined,
            brollMaxRatio: body.brollMaxRatio != null ? Number(body.brollMaxRatio) : undefined,
            speakerDetect: body.speakerDetect !== false,
            visualSpeaker: body.visualSpeaker === true,
            jcutSec: body.jcutSec != null ? Number(body.jcutSec) : 0,
          });
          return json(res, 201, { id: entry.id, version: entry.version, sentences: sentences.length, aspect: entry.doc.project.aspect, speakers: (entry.doc.items as any[]).filter((i) => i.reason?.startsWith('speaker:')).length });
        } catch (e: any) {
          return json(res, e?.http ?? 400, { code: e?.code ?? 'NEW_PROJECT_FAILED', error: String(e?.message ?? e) });
        }
      }

      if (path === '/api/transitions' && req.method === 'GET') {
        return json(res, 200, { types: TRANSITION_TYPES });
      }

      if (path === '/api/music' && req.method === 'GET') {
        try {
          const tracks = await getMusicCatalog();
          return json(res, 200, { total: tracks.length, tracks: tracks.slice(0, 60) });
        } catch (e: any) {
          return json(res, 500, { code: 'MUSIC_FAILED', error: String(e?.message ?? e) });
        }
      }

      if (path === '/api/templates' && req.method === 'GET') {
        return json(res, 200, { templates: TEMPLATES.map(({ id, position, label, variant, kicker, title, durationSec }) => ({ id, position, label, variant, kicker, title, durationSec })) });
      }

      // 素材台账（只读）：读 build/catalog.json（由 attach-broll 生成）
      if (path === '/api/broll' && req.method === 'GET') {
        try {
          const raw = readFileSync(resolve(process.cwd(), 'build/catalog.json'), 'utf8');
          const cat = JSON.parse(raw);
          return json(res, 200, { total: cat.items?.length ?? 0, items: cat.items ?? [] });
        } catch {
          return json(res, 404, { code: 'NO_CATALOG', error: '还没有素材目录，先跑一次 attach-broll 或 fetch-catalog' });
        }
      }

      if (path === '/api/doc' && req.method === 'POST') {
        const body = await readBody(req);
        const e = createDoc(body.doc ?? body);
        const g = checkDocument(e.doc);
        return json(res, 201, { ...shape(e), compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount } });
      }

      const mVersions = path.match(/^\/api\/doc\/([^/]+)\/versions$/);
      if (mVersions && req.method === 'GET') {
        if (!getDoc(mVersions[1])) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        return json(res, 200, { id: mVersions[1], versions: listVersions(mVersions[1]) });
      }

      // ---- 时间轴命令 ----
      const mCmd = path.match(/^\/api\/doc\/([^/]+)\/(split|ripple-delete|insert|undo|reorder|duplicate|batch-delete|batch-duplicate|add-template|apply-template|set-kind|add-transition-sfx|add-bgm|set-transition|apply-jcut|toggle-bilingual|set-bilingual-batch|apply-sentence-styles|apply-highlights|toggle-karaoke|apply-caption-animation|move-item)$/);
      if (mCmd && req.method === 'POST') {
        const id = mCmd[1];
        const cmd = mCmd[2];
        const e = getDoc(id);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        if (!Number.isInteger(body.baseVersion)) return json(res, 400, { code: 'BAD_OP', error: '缺少 baseVersion' });
        if (body.baseVersion !== e.version) {
          return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        }

        try {
          if (cmd === 'undo') {
            const u = undoDoc(id, body.baseVersion);
            const g = checkDocument(u.doc);
            return json(res, 200, { version: u.version, changed: [], undone: true, compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount } });
          }
          let next: any;
          let changed: string[] = [];
          if (cmd === 'split') {
            const r = splitAt(e.doc, String(body.itemId ?? ''), Number(body.localFrame));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'move-item') {
            const r = moveItem(e.doc, String(body.itemId ?? ''), Number(body.from ?? 0));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'apply-caption-animation') {
            const inAnim = ['none', 'fade', 'slideUp', 'slideDown', 'pop'].includes(String(body.inAnim)) ? String(body.inAnim) as any : 'fade';
            const outAnim = body.outAnim === 'none' ? 'none' : 'fade';
            const r = applyCaptionAnimation(e.doc, inAnim, outAnim);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'toggle-karaoke') {
            const r = setKaraoke(e.doc, body.on !== false);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'apply-highlights') {
            const mode = body.mode === 'reset' ? 'reset' : 'numbers';
            const r = applyHighlights(e.doc, mode);
            next = r.doc;
            changed = r.changed;
            (next as any)._count = r.count;
          } else if (cmd === 'apply-sentence-styles') {
            const preset = body.preset === 'reset' ? 'reset' : 'title-accent';
            const r = applySentenceStyles(e.doc, preset);
            next = r.doc;
            changed = r.changed;
            (next as any)._count = r.count;
          } else if (cmd === 'set-bilingual-batch') {
            const mode = ['all', 'none', 'titles', 'first'].includes(String(body.mode)) ? String(body.mode) as any : 'titles';
            const r = setBilingualBatch(e.doc, mode);
            next = r.doc;
            changed = r.changed;
            (next as any)._count = r.count;
          } else if (cmd === 'toggle-bilingual') {
            const shot = (e.doc.items as any[]).find((i) => i.id === String(body.shotId ?? ''));
            if (!shot) return json(res, 400, { code: 'NO_SHOT', error: '找不到镜头' });
            const hit = findCueAt(e.doc, shot.from);
            if (!hit) return json(res, 400, { code: 'NO_CUE', error: '该镜头没有字幕句' });
            const r = setCueBilingual(e.doc, hit.captionId, hit.cueIndex, !hit.bilingual);
            next = r.doc;
            changed = r.changed;
            (next as any)._toggled = !hit.bilingual;
          } else if (cmd === 'apply-jcut') {
            const r = applyJCut(e.doc, body.jcut != null ? Number(body.jcut) : 0.3);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'set-transition') {
            const r = setTransition(e.doc, String(body.itemId ?? ''), String(body.type ?? 'none'), Number(body.dur ?? 0.4));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'add-bgm') {
            const cat = await getMusicCatalog();
            const track = (body.trackId ? cat.find((t) => t.id === body.trackId) : undefined) ?? cat[0];
            if (!track) return json(res, 400, { code: 'NO_MUSIC', error: '素材库没有可用音乐' });
            const file = await ensureBgmFile(track);
            const r = addBgm(e.doc, { id: track.id, src: file.src, durationSec: file.durationSec }, { volume: Number.isFinite(body.volume) ? Number(body.volume) : undefined });
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'add-transition-sfx') {
            const r = addTransitionSfx(e.doc, { volume: Number.isFinite(body.volume) ? Number(body.volume) : undefined });
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'apply-template') {
            const r = applyTemplate(e.doc, String(body.templateId ?? ''), typeof body.title === 'string' ? body.title : undefined);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'set-kind') {
            const r = changeKind(e.doc, String(body.itemId ?? ''), String(body.kind ?? ''), body.params);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'add-template') {
            const position = body.position === 'tail' ? 'tail' : 'head';
            const r = addTemplate(e.doc, position, {
              title: typeof body.title === 'string' ? body.title : undefined,
              kicker: typeof body.kicker === 'string' ? body.kicker : undefined,
              durationSec: Number.isFinite(body.durationSec) ? Number(body.durationSec) : undefined,
            });
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'batch-delete') {
            const ranges = Array.isArray(body.ranges) ? body.ranges : [];
            if (!ranges.length) return json(res, 400, { code: 'BAD_OP', error: 'ranges 不能为空' });
            const r = batchDelete(e.doc, ranges);
            next = r.doc;
            changed = r.removed;
          } else if (cmd === 'batch-duplicate') {
            const ids = Array.isArray(body.itemIds) ? body.itemIds.map(String) : [];
            if (!ids.length) return json(res, 400, { code: 'BAD_OP', error: 'itemIds 不能为空' });
            const r = batchDuplicate(e.doc, ids);
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'reorder') {
            const r = reorderShots(e.doc, String(body.itemId ?? ''), Number(body.toIndex));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'duplicate') {
            const r = duplicateShot(e.doc, String(body.itemId ?? ''));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'ripple-delete') {
            const r = rippleDelete(e.doc, Number(body.from), Number(body.to));
            next = r.doc;
            changed = r.removed;
          } else {
            const it = body.item;
            if (!it || typeof it !== 'object') return json(res, 400, { code: 'BAD_OP', error: '缺少 item' });
            const r = insertItem(e.doc, it, Number(body.atFrame));
            next = r.doc;
            changed = r.changed;
          }
          validateDocument(next);
          const saved = replaceDoc(id, next);
          const g = checkDocument(saved.doc);
          return json(res, 200, {
            version: saved.version,
            changed,
            compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount, hits: g.hits },
          });
        } catch (err: any) {
          return json(res, 400, { code: 'TIMELINE_ERROR', error: String(err?.message ?? err) });
        }
      }

      const mThumb = path.match(/^\/api\/doc\/([^/]+)\/thumb$/);
      if (mThumb && req.method === 'GET') {
        try {
          const file = await renderDocStill(mThumb[1], 0, { scale: 0.3 });
          const buf = readFileSync(file);
          res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': String(buf.length), 'Cache-Control': 'max-age=60' });
          return res.end(buf);
        } catch (e: any) {
          return json(res, e?.http ?? 500, { code: e?.code ?? 'THUMB_FAILED', error: String(e?.message ?? e).slice(0, 200) });
        }
      }

      const mStill = path.match(/^\/api\/doc\/([^/]+)\/still$/);
      if (mStill && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const file = await renderDocStill(mStill[1], Number(body.frame ?? 0), { scale: Number(body.scale ?? 0.4) });
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
          return createReadStream(file).pipe(res);
        } catch (e: any) {
          return json(res, e?.http ?? 500, { code: e?.code ?? 'STILL_FAILED', error: String(e?.message ?? e).slice(0, 400) });
        }
      }

      const mWave = path.match(/^\/api\/doc\/([^/]+)\/waveform$/);
      if (mWave && req.method === 'GET') {
        const e = getDoc(mWave[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const buckets = Math.min(2000, Math.max(20, Number(url.searchParams.get('buckets') ?? 480)));
        try {
          const peaks = computeWaveform(e.doc, buckets);
          return json(res, 200, { buckets, peaks });
        } catch (err: any) {
          return json(res, 500, { code: 'WAVE_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      if (path === '/api/speaker-assets' && req.method === 'GET') {
        return json(res, 200, { assets: listSpeakers() });
      }
      if (path === '/api/speaker-assets/import' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const a = await importSpeaker(String(body.url ?? '').trim());
          return json(res, 201, a);
        } catch (err: any) {
          return json(res, 400, { code: 'SPEAKER_IMPORT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }
      const mSpkDel = path.match(/^\/api\/speaker-assets\/([^/]+)$/);
      if (mSpkDel && req.method === 'DELETE') {
        try {
          return json(res, 200, { removed: removeSpeaker(mSpkDel[1]) });
        } catch (err: any) {
          return json(res, 400, { code: 'SPEAKER_DELETE_FAILED', error: String(err?.message ?? err) });
        }
      }

      const mSrt = path.match(/^\/api\/doc\/([^/]+)\/subtitles\.srt$/);
      if (mSrt && req.method === 'GET') {
        const e = getDoc(mSrt[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const lang = (url.searchParams.get('lang') ?? 'zh') as 'zh' | 'en' | 'both';
        const srt = toSrt(e.doc, { lang: ['zh', 'en', 'both'].includes(lang) ? lang : 'zh' });
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="${mSrt[1]}.srt"`,
        });
        return res.end(srt);
      }

      const mTrans = path.match(/^\/api\/doc\/([^/]+)\/translate-captions$/);
      if (mTrans && req.method === 'POST') {
        const e = getDoc(mTrans[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        if (body.baseVersion != null && Number(body.baseVersion) !== e.version) {
          return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：当前 v${e.version}` });
        }
        try {
          const d = JSON.parse(JSON.stringify(e.doc)) as any;
          const cues: any[] = [];
          for (const it of d.items ?? []) if (it.type === 'caption') for (const c of it.cues ?? []) cues.push(c);
          const texts = cues.map((c) => String(c.text ?? ''));
          const translated = await translateBatch(texts, { model: body.model });
          cues.forEach((c, i) => { c.textEn = translated[i]; });
          validateDocument(d);
          const saved = replaceDoc(e.id, d);
          return json(res, 200, { version: saved.version, count: cues.length });
        } catch (err: any) {
          return json(res, 400, { code: 'TRANSLATE_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mJy = path.match(/^\/api\/doc\/([^/]+)\/export\/jianying$/);
      if (mJy && req.method === 'POST') {
        const e = getDoc(mJy[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        try {
          const r = await exportJianying(mJy[1], e.doc);
          res.writeHead(200, {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="${r.name}"`,
            'Content-Length': String(r.zip.length),
            'X-Draft-Stats': JSON.stringify(r.stats),
          });
          return res.end(r.zip);
        } catch (err: any) {
          return json(res, 500, { code: 'JY_EXPORT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mMeta = path.match(/^\/api\/doc\/([^/]+)\/meta$/);
      if (mMeta && req.method === 'PATCH') {
        const body = await readBody(req);
        try {
          const e = renameDoc(mMeta[1], String(body.name ?? ''));
          return json(res, 200, { id: e.id, name: e.name });
        } catch (err: any) {
          return json(res, err?.http ?? 400, { code: err?.code ?? 'RENAME_FAILED', error: String(err?.message ?? err) });
        }
      }

      const mVerDoc = path.match(/^\/api\/doc\/([^/]+)\/version\/(\d+)$/);
      if (mVerDoc && req.method === 'GET') {
        const v = getVersionDoc(mVerDoc[1], Number(mVerDoc[2]));
        if (!v) return json(res, 404, { code: 'NO_VERSION', error: '版本不存在' });
        return json(res, 200, { version: Number(mVerDoc[2]), updatedAt: v.updatedAt, doc: v.doc });
      }

      const mRestore = path.match(/^\/api\/doc\/([^/]+)\/restore$/);
      if (mRestore && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const e = restoreVersion(mRestore[1], Number(body.baseVersion), Number(body.version));
          const g = checkDocument(e.doc);
          return json(res, 200, { version: e.version, restoredFrom: Number(body.version), compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount } });
        } catch (err: any) {
          return json(res, err?.http ?? 400, { code: err?.code ?? 'RESTORE_FAILED', error: String(err?.message ?? err) });
        }
      }

      const mComp = path.match(/^\/api\/doc\/([^/]+)\/compliance$/);
      if (mComp && req.method === 'GET') {
        const e = getDoc(mComp[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const g = checkDocument(e.doc);
        return json(res, 200, { id: e.id, version: e.version, blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount, hits: g.hits });
      }

      const mDoc = path.match(/^\/api\/doc\/([^/]+)$/);
      if (mDoc) {
        const id = mDoc[1];
        if (req.method === 'DELETE') {
          const ok = deleteDoc(id);
          return ok ? json(res, 200, { deleted: id }) : json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        }
        if (req.method === 'GET') {
          const e = getDoc(id);
          if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
          return json(res, 200, shape(e));
        }
        if (req.method === 'PATCH') {
          const body = await readBody(req);
          if (!Number.isInteger(body.baseVersion)) {
            return json(res, 400, { code: 'BAD_OP', error: '缺少 baseVersion' });
          }
          if (!Array.isArray(body.ops) || !body.ops.length) {
            return json(res, 400, { code: 'BAD_OP', error: 'ops 必须是非空数组' });
          }
          const r = patchDoc(id, body.baseVersion, body.ops);
          const g = checkDocument(getDoc(id)!.doc);
          return json(res, 200, { ...r, compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount, hits: g.hits } });
        }
      }

      if (path === '/api/render' && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(String(body.docId ?? ''));
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        if (body.aspect && body.aspect !== e.doc.project.aspect) {
          return json(res, 400, { code: 'ASPECT_MISMATCH', error: `render.aspect=${body.aspect} 与文档 ${e.doc.project.aspect} 不一致` });
        }
        const g = checkDocument(e.doc);
        if (g.blocked && body.force !== true) {
          return json(res, 422, {
            code: 'COMPLIANCE_BLOCK',
            error: `有 ${g.blockCount} 处违规词未处理；改完再渲，或显式传 force=true`,
            hits: g.hits.map((h) => ({ itemId: h.itemId, where: h.where, word: h.word, ruleId: h.ruleId, hint: h.hint, suggest: h.suggest })),
          });
        }
        const job = enqueueRender(e.id, e.version, e.doc, {
          voDir: typeof body.voDir === 'string' ? body.voDir : undefined,
          withoutCaptions: body.withoutCaptions === true,
        });
        return json(res, 202, { jobId: job.id, status: job.status, compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount } });
      }

      const mJob = path.match(/^\/api\/jobs\/([^/]+)$/);
      if (mJob && req.method === 'DELETE') {
        const ok = cancelJob(mJob[1]);
        return ok ? json(res, 200, { canceled: mJob[1] }) : json(res, 404, { code: 'JOB_NOT_CANCELABLE', error: '任务不存在或已结束' });
      }
      if (mJob && req.method === 'GET') {
        const j = getJob(mJob[1]);
        if (!j) return json(res, 404, { code: 'JOB_NOT_FOUND', error: '任务不存在' });
        return json(res, 200, j);
      }

      if (path === '/api/jobs' && req.method === 'GET') {
        return json(res, 200, { jobs: listJobs() });
      }

      const mFile = path.match(/^\/api\/jobs\/([^/]+)\/file$/);
      if (mFile && req.method === 'GET') {
        const f = jobFile(mFile[1]);
        if (!f) return json(res, 404, { code: 'OUTPUT_NOT_READY', error: '成片还没生成' });
        const st = statSync(f);
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': st.size,
          'Content-Disposition': `inline; filename="${mFile[1]}.mp4"`,
          'Access-Control-Allow-Origin': '*',
        });
        return createReadStream(f).pipe(res);
      }

      return json(res, 404, { code: 'NOT_FOUND', error: `未知路径：${req.method} ${path}` });
    } catch (e: any) {
      const http = e?.http ?? 500;
      return json(res, http, { code: e?.code ?? 'INTERNAL', error: String(e?.message ?? e) });
    }
  });
}

/* 直接运行：tsx src/server/http.ts --port 8902 */
if (process.argv[1]?.endsWith('http.ts')) {
  const i = process.argv.indexOf('--port');
  const port = i >= 0 ? Number(process.argv[i + 1]) : 8902;
  const server = createApiServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`api listening on http://127.0.0.1:${port}`);
  });
}
