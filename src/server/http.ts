/**
 * 内存版 HTTP 服务（P1-1）
 *
 * GET    /health
 * GET    /api/doc/:id
 * POST   /api/doc            （建文档，便于联调）
 * PATCH  /api/doc/:id        {baseVersion, ops[]}
 * POST   /api/render         {docId, version?, aspect?, quality?}
 * POST   /api/ingest/video   二进制上传口播原片（?filename=&title=&aspect=）
 * GET    /api/jobs/:id
 * GET    /api/docs
 */
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { createDoc, deleteDoc, getDoc, listDocs, listTrash, listVersions, patchDoc, purgeExpiredTrash, purgeTrash, renameDoc, restoreTrash, fingerprintsOf, type Entry } from './store.js';
import { checkDocument } from '../compliance/gate.js';
import { validateDocument } from '../schema/document.js';
import { serveWeb } from './static.js';
import { guardRequest, tokenConfigured, tokenCookie, tokenFromRequest, tokenMatches } from './guard.js';
import { hitRateLimit, paidBucket, rateLimitRpm } from './rate-limit.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
import { archiveUserSpec, readUserSpec, userSpecInfo, writeUserSpec } from './user-spec.js';
import { batchDelete, batchDuplicate, duplicateShot, insertItem, reorderShots, rippleDelete, splitAt } from '../timeline/edit.js';
import { replaceDoc, undoDoc, getVersionDoc, restoreVersion } from './store.js';
import { addTemplate } from '../templates/title.js';
import { TEMPLATES, applyTemplate } from '../templates/library.js';
import { changeKind } from '../timeline/kind.js';
import { addTransitionSfx } from '../timeline/transition-sfx.js';
import { addBgm, ensureBgmFile, getMusicCatalog } from '../audio/bgm.js';
import { duckBgm } from '../audio/duck.js';
import { TRANSITION_TYPES, setTransition } from '../timeline/transition.js';
import { applyJCut, applyLCut } from '../timeline/audio-cuts.js';
import { moveItem } from '../timeline/move.js';
import { deleteAudio, duplicateAudio, splitAudioAt } from '../timeline/audio-edit.js';
import { renderDocStill, shutdownStillWorker } from './still.js';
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
import { exportFcp7 } from '../export/fcp7.js';
import { parseChatMessage } from '../chat/parse.js';
import { executeIntent } from '../chat/execute.js';
import { Intent } from '../chat/intents.js';
import { cancelLipSyncJob, createLipSyncJob, getLipSyncJob, listLipSyncJobs, listLipSyncProviders } from '../ai/lipsync.js';
import { planAvatarLipSync } from '../avatar/plan.js';
import { enhanceDocAsset } from '../enhance/asset.js';
import { cancelEnhanceJobAsync, getEnhanceJobAsync, getEnhanceQueueStats, initEnhanceJobs, listEnhanceJobsAsync, startEnhanceBatch } from '../enhance/jobs.js';
import { cancelAvatarJob, getAvatarJob, listAvatarJobs, startAvatarJob } from '../avatar/jobs.js';
import { importSpeaker, listSpeakers, removeSpeaker } from '../assets/speakers.js';
import { dataRoot, putAssetFromFile, putStillFromFile } from '../assets/store.js';
import { systemInfo } from './system.js';
import { ingestVideo } from '../ingest/video.js';
import { ingestAudio } from '../ingest/audio.js';
import { buildMixProject } from '../pipeline/mix.js';
import { deleteSentence, deleteWord, updateTranscriptText } from '../transcript/edit.js';
import { brollCandidates, ensureCandidateStill, ensureCandidateThumb, thumbFile } from '../broll/candidates.js';
import { planTalkingShots } from '../plan/talking-rules.js';
import { planAutoBroll } from '../broll/auto-plan.js';
import { planAutoTransitions } from '../timeline/auto-transition.js';
import { normalizeCaptionDoc } from '../captions/split.js';
import { parseSilenceLog, summarizeSilence } from '../audio/silence.js';
import { removeSilence } from '../timeline/silence-edit.js';
import { cutSourceSilence, rebuildAfterSourceCut } from '../audio/precut.js';
import { planMatrix, materializeMatrix } from '../batch/matrix.js';
import { getBatch, listBatches, newBatchId, saveBatch, type BatchManifest } from '../batch/store.js';
import { archiveBatchManifest, batchIsTerminal, batchSummary } from '../batch/archive.js';
import { startBatchWatcher, syncBatch } from '../batch/watcher.js';
import { loadCatalog } from '../assets/catalog.js';

import type { RenderJob } from './render.js';
import { cancelJob, enqueueRender, getJob, jobFile, listJobs } from './render.js';
let jobSeq = 0;

function json(res: ServerResponse, code: number, body: unknown) {
  const s = JSON.stringify(body);
  // 同源页面不需要 CORS 头；跨源请求已在入口被 guardRequest 拦掉。
  // （原先 ACAO:* + 放行所有方法 = 任何网页都能驱动本地 API）
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(s),
  });
  res.end(s);
}

/** JSON 请求体上限（默认 64MB，够大文档的 ops；`MAICUT_MAX_JSON_MB` 可调） */
function maxJsonBytes(): number {
  const mb = Number(process.env.MAICUT_MAX_JSON_MB ?? 64);
  return Math.max(1, Number.isFinite(mb) ? mb : 64) * 1024 * 1024;
}

async function readBody(req: IncomingMessage): Promise<any> {
  const limit = maxJsonBytes();
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > limit) {
    throw Object.assign(new Error(`请求体超过 ${Math.round(limit / 1024 / 1024)}MB`), { code: 'PAYLOAD_TOO_LARGE', http: 413 });
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    total += (c as Buffer).length;
    if (total > limit) {
      throw Object.assign(new Error(`请求体超过 ${Math.round(limit / 1024 / 1024)}MB`), { code: 'PAYLOAD_TOO_LARGE', http: 413 });
    }
    chunks.push(c as Buffer);
  }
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

/** 上传流 → 临时文件；超过上限直接中止，不把整段读进内存 */
function statSyncSafe(p: string): ReturnType<typeof statSync> | null {
  try { return statSync(p); } catch { return null; }
}

function saveUpload(req: IncomingMessage, file: string, maxBytes: number): Promise<number> {
  return new Promise((ok, fail) => {
    const ws = createWriteStream(file);
    let bytes = 0;
    let tooLarge = false;
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) fail(err);
      else ok(bytes);
    };
    req.on('data', (chunk: Buffer) => {
      if (tooLarge) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        tooLarge = true;
        ws.end();
        req.resume(); // 丢弃剩余数据，避免占用连接
        return;
      }
      if (!ws.write(chunk)) {
        req.pause();
        ws.once('drain', () => req.resume());
      }
    });
    req.on('end', () => ws.end());
    req.on('error', (e) => done(e));
    ws.on('error', (e) => done(e));
    ws.on('finish', () => {
      if (tooLarge) {
        fail(Object.assign(new Error(`文件超过上限 ${Math.round(maxBytes / 1024 / 1024)}MB`), { code: 'PAYLOAD_TOO_LARGE', http: 413 }));
      } else done();
    });
  });
}

export type ApiDeps = {
  /** 测试可注入，避免真实 ASR/ffmpeg */
  ingestVideo?: typeof ingestVideo;
  /** 测试可注入，避免真实 LLM */
  chatParse?: typeof parseChatMessage;
  /** P10 测试可注入，避免真实供应商/ffmpeg */
  lipsync?: {
    create?: typeof createLipSyncJob;
    get?: typeof getLipSyncJob;
    list?: typeof listLipSyncJobs;
    cancel?: typeof cancelLipSyncJob;
  };
  avatar?: {
    start?: typeof startAvatarJob;
    get?: typeof getAvatarJob;
    cancel?: typeof cancelAvatarJob;
    list?: typeof listAvatarJobs;
  };
};

export function createApiServer(deps: ApiDeps = {}) {
  return createHttpServer(async (req, res) => {
    // 来源闸门：Host 白名单（防 DNS rebinding）+ Origin 同源校验（防 drive-by localhost）。
    // 放在最前面——静态页、/api、/health 一视同仁。
    const denied = guardRequest(req.headers);
    if (denied) return json(res, denied.status, { code: denied.code, error: denied.error });
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    if (req.method === 'OPTIONS') return json(res, 204, {});

    // 可选访问令牌：只有设了 MAICUT_TOKEN 才开（默认本机自用不变）。/health 豁免（监控用）。
    if (tokenConfigured() && path !== '/health') {
      const got = tokenFromRequest(req.headers, url);
      if (!got || !tokenMatches(got.token)) {
        return json(res, 401, {
          code: 'UNAUTHORIZED',
          error: '需要访问令牌：x-maicut-token 请求头 / Authorization: Bearer / Cookie maicut_token / ?token=',
        });
      }
      if (got.from === 'query') {
        // 浏览器带 ?token= 打开 → 种 cookie（HttpOnly）→ 302 去掉 query，别把 token 留在历史/Referer
        res.setHeader('Set-Cookie', tokenCookie(got.token, String(req.headers['x-forwarded-proto'] ?? '') === 'https'));
        if (req.method === 'GET' && !path.startsWith('/api/')) {
          const clean = new URL(url);
          clean.searchParams.delete('token');
          res.writeHead(302, { Location: `${clean.pathname}${clean.search}` });
          return res.end();
        }
      }
    }

    // 付费 AI 接口限速（仅 POST/PATCH 的付费路径；普通读写/渲染不受影响）。
    // 默认 60 次/分钟共享桶；MAICUT_RATE_LIMIT_RPM=0 关闭。
    {
      const bucket = paidBucket(req.method ?? 'GET', path);
      if (bucket) {
        const rl = hitRateLimit(bucket);
        const limit = rateLimitRpm();
        if (Number.isFinite(limit) && limit > 0) res.setHeader('X-RateLimit-Limit', String(limit));
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          return json(res, 429, { code: 'RATE_LIMITED', error: `AI 接口限速：${rl.retryAfterSec}s 后再试（MAICUT_RATE_LIMIT_RPM，当前 ${limit}/分钟）`, retryAfterSec: rl.retryAfterSec });
        }
        if (Number.isFinite(rl.remaining)) res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
      }
    }

    try {
      // 我们的编辑器页面（同源托管，避免 CORS）
      if (serveWeb(req, res, path)) return;

      // 砚坪乐模型规格回写：浏览器改完摆件 → 存回服务器，作为下一版调整的输入
      if (path === '/api/yp-spec' && req.method === 'GET') {
        const rec = readUserSpec();
        if (!rec) { res.writeHead(204); return res.end(); } // 204：没有，且不在控制台留 404 红字
        return json(res, 200, rec);
      }
      if (path === '/api/yp-spec' && req.method === 'POST') {
        if (Number(req.headers['content-length'] ?? 0) > 32 * 1024 * 1024) {
          return json(res, 413, { code: 'YP_SPEC_TOO_LARGE', error: '规格超过 32 MB' });
        }
        const body = await readBody(req);
        const saved = writeUserSpec(body);
        // 同步到项目 JSON 并重新发布砚坪乐页面（后台跑，不阻塞响应；脚本不存在就只存不发布）
        let sync = false;
        try {
          const script = process.env.MAICUT_SYNC_USER_SPEC ?? '/root/3D建模/交接包/tools/sync_user_spec.sh';
          if (existsSync(script)) {
            const { spawn } = await import('node:child_process');
            spawn('bash', [script], { detached: true, stdio: 'ignore' }).unref();
            sync = true;
          }
        } catch { /* 同步失败不影响保存本身 */ }
        return json(res, 200, { ok: true, ...saved, sync, file: userSpecInfo().file });
      }
      if (path === '/api/yp-spec' && req.method === 'DELETE') {
        const archived = archiveUserSpec();
        return archived ? json(res, 200, { ok: true, archived }) : json(res, 404, { code: 'YP_SPEC_NONE', error: '没有可归档的用户修改' });
      }

      if (path === '/health') return json(res, 200, { ok: true });
      if (path === '/api/system') return json(res, 200, systemInfo());

      // P8 批量增强任务
      if (path === '/api/enhance/batch' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const job = startEnhanceBatch(String(body.docId ?? ''), Array.isArray(body.assetIds) ? body.assetIds.map(String) : [], Array.isArray(body.ops) ? body.ops.map(String) : [], body.replace === true, body.baseVersion != null ? Number(body.baseVersion) : undefined);
          return json(res, 202, { job });
        } catch (e: any) {
          return json(res, e?.http ?? 422, { code: e?.code ?? 'ENHANCE_BATCH_FAILED', error: String(e?.message ?? e) });
        }
      }
      const mEnhJob = path.match(/^\/api\/enhance\/jobs\/([^/]+)$/);
      if (mEnhJob && req.method === 'GET') {
        const j = await getEnhanceJobAsync(mEnhJob[1]);
        return j ? json(res, 200, j) : json(res, 404, { code: 'JOB_NOT_FOUND', error: '任务不存在' });
      }
      if (mEnhJob && req.method === 'DELETE') {
        const ok = await cancelEnhanceJobAsync(mEnhJob[1]);
        return ok ? json(res, 200, { canceled: mEnhJob[1] }) : json(res, 404, { code: 'JOB_NOT_CANCELABLE', error: '任务不存在或已结束' });
      }
      if (path === '/api/enhance/jobs' && req.method === 'GET') {
        return json(res, 200, { jobs: await listEnhanceJobsAsync() });
      }
      if (path === '/api/enhance/queue' && req.method === 'GET') {
        return json(res, 200, await getEnhanceQueueStats());
      }

      // P8 资产增强（A/B 或 replace）
      if (path === '/api/enhance' && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(String(body.docId ?? ''));
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        if (body.baseVersion != null && body.baseVersion !== e.version) return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        const ops = Array.isArray(body.ops) ? body.ops.map(String) : [];
        try {
          const r = enhanceDocAsset(e.doc, String(body.assetId ?? ''), ops, { replace: body.replace === true });
          validateDocument(r.doc);
          const saved = replaceDoc(e.id, r.doc);
          return json(res, 200, { version: saved.version, assetId: r.assetId, src: r.src, enhancements: r.enhancements, warnings: r.warnings, metrics: r.metrics });
        } catch (err: any) {
          return json(res, err?.http ?? 422, { code: err?.code ?? 'ENHANCE_FAILED', error: String(err?.message ?? err) });
        }
      }

      // 素材库：新建数字人模板/口型面板选图或视频
      if (path === '/api/assets' && req.method === 'GET') {
        const kindParam = String(url.searchParams.get('kind') ?? 'image,video').toLowerCase();
        const want = new Set(kindParam.split(',').map((x) => x.trim()).filter(Boolean));
        const dirs: Array<{ dir: string; type: 'video' | 'image' | 'audio' }> = [
          { dir: 'avatar', type: 'video' }, { dir: 'video', type: 'video' }, { dir: 'broll', type: 'video' },
          { dir: 'still', type: 'image' }, { dir: 'vo', type: 'audio' }, { dir: 'bgm', type: 'audio' },
        ];
        const extType = (f: string): 'video' | 'image' | 'audio' | null => {
          const e = extname(f).toLowerCase();
          if (['.mp4', '.mov', '.webm', '.m4v'].includes(e)) return 'video';
          if (['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(e)) return 'image';
          if (['.wav', '.mp3', '.m4a', '.aac'].includes(e)) return 'audio';
          return null;
        };
        const out: any[] = [];
        for (const d of dirs) {
          if (!want.has(d.type) && !want.has('all')) continue;
          const full = join(dataRoot(), 'assets', d.dir);
          if (!statSyncSafe(full)) continue;
          for (const f of readdirSync(full).slice(0, 300)) {
            const t = extType(f);
            if (!t) continue;
            if (t !== d.type && t !== 'image') continue;
            const fp = join(full, f);
            const st = statSyncSafe(fp);
            if (!st) continue;
            out.push({ id: `assets/${d.dir}/${f}`, url: `assets/${d.dir}/${f}`, name: f, type: t, sizeBytes: st.size, folder: d.dir });
          }
        }
        out.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
        return json(res, 200, { assets: out });
      }
      if (path === '/api/assets' && req.method === 'POST') {
        const filename = String(url.searchParams.get('filename') ?? 'upload.bin');
        const ext = extname(filename).toLowerCase();
        const kind = ['video', 'image', 'audio'].includes(String(url.searchParams.get('kind'))) ? String(url.searchParams.get('kind')) : '';
        const kindByExt = ['.mp4', '.mov', '.webm'].includes(ext) ? 'video' : ['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(ext) ? 'image' : ['.wav', '.mp3', '.m4a', '.aac'].includes(ext) ? 'audio' : '';
        const finalKind = kind || kindByExt;
        if (!finalKind) return json(res, 415, { code: 'UNSUPPORTED_TYPE', error: `不支持的素材格式：${ext || '(无扩展名)'}` });
        const maxBytes = Math.max(1, Number(process.env.MAICUT_MAX_ASSET_MB ?? 512)) * 1024 * 1024;
        if (Number(req.headers['content-length'] ?? 0) > maxBytes) return json(res, 413, { code: 'PAYLOAD_TOO_LARGE', error: `素材超过 ${Math.round(maxBytes / 1024 / 1024)}MB` });
        const tmp = mkdtempSync(join(tmpdir(), 'maicut-asset-'));
        const file = join(tmp, `asset${ext}`);
        try {
          const bytes = await saveUpload(req, file, maxBytes);
          if (!bytes) return json(res, 400, { code: 'EMPTY_UPLOAD', error: '没有收到文件内容' });
          const folder = finalKind === 'image' ? 'still' : finalKind === 'audio' ? 'vo' : 'avatar';
          const put = putAssetFromFile(file, folder, ext.replace(/^\./, ''));
          return json(res, 201, { id: put.src, url: put.src, name: filename, type: finalKind, sizeBytes: put.sizeBytes });
        } finally {
          rmSync(tmp, { recursive: true, force: true });
        }
      }

      // 口播视频导入：二进制上传（body = 原片），参数走 query
      if (path === '/api/ingest/video' && req.method === 'POST') {
        const filename = String(url.searchParams.get('filename') ?? 'upload.mp4');
        const title = (url.searchParams.get('title') ?? '').trim() || undefined;
        const aspectParam = url.searchParams.get('aspect');
        const aspect = aspectParam === '16:9' || aspectParam === '9:16' ? aspectParam : undefined;
        const enhanceParam = String(url.searchParams.get('enhance') ?? '');
        const parts = enhanceParam.split(',');
        const enhance = { audio: parts.includes('audio'), stabilize: parts.includes('stabilize'), denoise: parts.includes('denoise'), sharpen: parts.includes('sharpen'), gate: parts.includes('gate'), deesser: parts.includes('deesser'), eq: parts.includes('eq') };
        const maxBytes = Math.max(1, Number(process.env.MAICUT_MAX_UPLOAD_MB ?? 512)) * 1024 * 1024;
        const declared = Number(req.headers['content-length'] ?? 0);
        if (declared > maxBytes) {
          return json(res, 413, { code: 'PAYLOAD_TOO_LARGE', error: `文件超过上限 ${Math.round(maxBytes / 1024 / 1024)}MB` });
        }
        const tmp = mkdtempSync(join(tmpdir(), 'maicut-upload-'));
        const ext = extname(filename).toLowerCase() || '.mp4';
        const file = join(tmp, `upload${ext}`);
        try {
          const bytes = await saveUpload(req, file, maxBytes);
          if (!bytes) return json(res, 400, { code: 'EMPTY_UPLOAD', error: '没有收到文件内容' });
          const r = await (deps.ingestVideo ?? ingestVideo)({
            file,
            filename,
            mime: String(req.headers['content-type'] ?? '') || undefined,
            title,
            aspect,
            enhance,
          });
          return json(res, 201, {
            id: r.entry.id,
            version: r.entry.version,
            name: r.entry.name,
            sentences: r.sentences,
            durationSec: r.probe.durationSec,
            width: r.probe.width,
            height: r.probe.height,
            fps: r.probe.fps,
            aspect: r.entry.doc.project.aspect,
            asrMs: r.stats.asrMs,
            totalMs: r.stats.totalMs,
            chars: r.stats.chars,
            warnings: r.warnings,
            enhancements: r.enhancements,
          });
        } catch (e: any) {
          return json(res, e?.http ?? 500, {
            code: e?.code ?? 'INGEST_FAILED',
            error: String(e?.message ?? e),
            ...(e?.original ? { original: e.original } : {}),
          });
        } finally {
          rmSync(tmp, { recursive: true, force: true });
        }
      }

      // 录音导入：音频 → 波形底片 → 现有口播管线
      if (path === '/api/ingest/audio' && req.method === 'POST') {
        const filename = String(url.searchParams.get('filename') ?? 'upload.wav');
        const title = (url.searchParams.get('title') ?? '').trim() || undefined;
        const aspectParam = url.searchParams.get('aspect');
        const aspect = aspectParam === '16:9' ? '16:9' : '9:16';
        const maxBytes = Math.max(1, Number(process.env.MAICUT_MAX_UPLOAD_MB ?? 512)) * 1024 * 1024;
        const declared = Number(req.headers['content-length'] ?? 0);
        if (declared > maxBytes) return json(res, 413, { code: 'PAYLOAD_TOO_LARGE', error: `文件超过上限 ${Math.round(maxBytes / 1024 / 1024)}MB` });
        const tmp = mkdtempSync(join(tmpdir(), 'maicut-audio-upload-'));
        const ext = extname(filename).toLowerCase() || '.wav';
        if (!['.wav', '.mp3', '.m4a', '.aac', '.flac', '.ogg', '.opus'].includes(ext)) return json(res, 415, { code: 'UNSUPPORTED_TYPE', error: `不支持的音频格式：${ext}` });
        const file = join(tmp, `upload${ext}`);
        try {
          const bytes = await saveUpload(req, file, maxBytes);
          if (!bytes) return json(res, 400, { code: 'EMPTY_UPLOAD', error: '没有收到文件内容' });
          const r = await ingestAudio({ file, filename, title, aspect });
          return json(res, 201, { id: r.entry.id, version: r.entry.version, name: r.entry.name, sentences: r.sentences, durationSec: r.probe.durationSec, width: r.probe.width, height: r.probe.height, fps: r.probe.fps, aspect: r.entry.doc.project.aspect, asrMs: r.stats.asrMs, totalMs: r.stats.totalMs, chars: r.stats.chars, warnings: r.warnings, enhancements: r.enhancements });
        } catch (e: any) {
          return json(res, e?.http ?? 500, { code: e?.code ?? 'AUDIO_INGEST_FAILED', error: String(e?.message ?? e) });
        } finally {
          rmSync(tmp, { recursive: true, force: true });
        }
      }

      if (path === '/api/docs' && req.method === 'GET') return json(res, 200, { docs: listDocs() });

      /* ── 回收站（产品设计 2026-12-14：删项目可恢复） ───────────────── */
      if (path === '/api/trash' && req.method === 'GET') return json(res, 200, { items: listTrash() });
      {
        const mTrashRestore = path.match(/^\/api\/trash\/([^/]+)\/restore$/);
        if (mTrashRestore && req.method === 'POST') {
          const r = restoreTrash(mTrashRestore[1]);
          if (!r) return json(res, 404, { code: 'TRASH_NOT_FOUND', error: '回收站里没有这一条' });
          return json(res, 200, { id: r.id, restored: true, renamed: r.renamed });
        }
        const mTrashOne = path.match(/^\/api\/trash\/([^/]+)$/);
        if (mTrashOne && req.method === 'DELETE') {
          const ok = purgeTrash(mTrashOne[1]);
          return ok ? json(res, 200, { purged: mTrashOne[1] }) : json(res, 404, { code: 'TRASH_NOT_FOUND', error: '回收站里没有这一条' });
        }
      }

      // P10 选择性数字人口型模板
      const mAvatarPlan = path.match(/^\/api\/doc\/([^/]+)\/avatar\/plan$/);
      if (mAvatarPlan && req.method === 'POST') {
        const e = getDoc(mAvatarPlan[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        if (body.baseVersion != null && body.baseVersion !== e.version) return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        const next: any = JSON.parse(JSON.stringify(e.doc));
        const assetId = body.assetId ?? next.project?.avatar?.assetId;
        const consentId = body.consentId ?? next.project?.avatar?.consentId;
        if (!assetId) return json(res, 422, { code: 'AVATAR_ASSET_REQUIRED', error: '缺少人像 assetId' });
        if (!consentId) return json(res, 422, { code: 'CONSENT_REQUIRED', error: '缺少 consentId' });
        if (!next.assets?.[assetId]) return json(res, 422, { code: 'AVATAR_ASSET_MISSING', error: `assets 里没有 ${assetId}` });
        next.project.avatar = {
          assetId, consentId,
          provider: body.provider ?? next.project.avatar?.provider ?? 'videoretalk',
          ...(body.avatarId ?? next.project.avatar?.avatarId ? { avatarId: body.avatarId ?? next.project.avatar?.avatarId } : {}),
          ...(body.voiceId ?? next.project.avatar?.voiceId ? { voiceId: body.voiceId ?? next.project.avatar?.voiceId } : {}),
          policy: {
            mode: body.mode ?? next.project.avatar?.policy?.mode ?? 'head-tail',
            maxLipSyncSec: body.maxLipSyncSec != null ? Number(body.maxLipSyncSec) : next.project.avatar?.policy?.maxLipSyncSec ?? 45,
            headCount: body.headCount != null ? Number(body.headCount) : next.project.avatar?.policy?.headCount ?? 1,
            tailCount: body.tailCount != null ? Number(body.tailCount) : next.project.avatar?.policy?.tailCount ?? 1,
            ...(body.shotIds ?? next.project.avatar?.policy?.shotIds ? { shotIds: body.shotIds ?? next.project.avatar?.policy?.shotIds } : {}),
          },
        };
        try {
          const r = planAvatarLipSync(next, { mode: next.project.avatar.policy.mode, headCount: next.project.avatar.policy.headCount, tailCount: next.project.avatar.policy.tailCount, shotIds: next.project.avatar.policy.shotIds, maxLipSyncSec: next.project.avatar.policy.maxLipSyncSec });
          const docNext: any = { ...r.doc, meta: { ...(r.doc.meta ?? {}), lastEditSource: 'avatar' } };
          validateDocument(docNext);
          const saved = replaceDoc(e.id, docNext);
          return json(res, 200, { version: saved.version, changed: r.plan.filter((p) => p.selected).map((p) => p.shotId), plan: r.plan, totalSec: r.totalSec, estimateCostUsd: r.estimateCostUsd, estimateSec: r.estimateSec, warnings: r.warnings });
        } catch (err: any) {
          return json(res, err?.http ?? 422, { code: err?.code ?? 'AVATAR_PLAN_FAILED', error: String(err?.message ?? err) });
        }
      }

      const mAvatarGen = path.match(/^\/api\/doc\/([^/]+)\/avatar\/generate$/);
      if (mAvatarGen && req.method === 'POST') {
        const e = getDoc(mAvatarGen[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        if (body.baseVersion != null && body.baseVersion !== e.version) return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        const targets = (e.doc.items as any[]).filter((i) => i.type === 'composite' && i.params?.lipSync === true);
        if (!targets.length) return json(res, 422, { code: 'NO_LIPSYNC_SHOTS', error: '没有 lipSync=true 的镜头，先调用 avatar/plan' });
        const job = (deps.avatar?.start ?? startAvatarJob)(e.id, e.doc);
        return json(res, 202, { job });
      }

      const mAvatarJob = path.match(/^\/api\/avatar\/jobs\/([^/]+)$/);
      if (mAvatarJob && req.method === 'GET') {
        const j = (deps.avatar?.get ?? getAvatarJob)(mAvatarJob[1]);
        return j ? json(res, 200, j) : json(res, 404, { code: 'JOB_NOT_FOUND', error: '任务不存在' });
      }
      if (mAvatarJob && req.method === 'DELETE') {
        const ok = (deps.avatar?.cancel ?? cancelAvatarJob)(mAvatarJob[1]);
        return ok ? json(res, 200, { canceled: mAvatarJob[1] }) : json(res, 404, { code: 'JOB_NOT_CANCELABLE', error: '任务不存在或已结束' });
      }
      if (path === '/api/avatar/jobs' && req.method === 'GET') {
        return json(res, 200, { jobs: (deps.avatar?.list ?? listAvatarJobs)() });
      }

      // P10 数字人/口型同步
      if (path === '/api/lipsync/providers' && req.method === 'GET') {
        return json(res, 200, { providers: listLipSyncProviders() });
      }
      if (path === '/api/lipsync/jobs' && req.method === 'GET') {
        return json(res, 200, { jobs: (deps.lipsync?.list ?? listLipSyncJobs)() });
      }
      if (path === '/api/lipsync/jobs' && req.method === 'POST') {
        const body = await readBody(req);
        const consentId = String(body.consentId ?? '').trim();
        if (!consentId) return json(res, 422, { code: 'CONSENT_REQUIRED', error: '数字人/口型仅限已授权形象：缺少 consentId' });
        if (!body.image && !body.imageAssetId) return json(res, 422, { code: 'IMAGE_REQUIRED', error: '缺少人像 image 或 imageAssetId' });
        if (!body.audio && !body.audioAssetId) return json(res, 422, { code: 'AUDIO_REQUIRED', error: '缺少音频 audio 或 audioAssetId' });
        try {
          const job = (deps.lipsync?.create ?? createLipSyncJob)({
            image: body.image,
            imageAssetId: body.imageAssetId,
            audio: body.audio,
            audioAssetId: body.audioAssetId,
            consentId,
            avatarId: body.avatarId,
            voiceId: body.voiceId,
            title: body.title,
            provider: body.provider,
            maxCostUsd: body.maxCostUsd != null ? Number(body.maxCostUsd) : undefined,
            ingest: body.ingest !== false,
            timeoutMs: body.timeoutMs != null ? Number(body.timeoutMs) : undefined,
          });
          return json(res, 202, { job });
        } catch (e: any) {
          return json(res, e?.http ?? 422, { code: e?.code ?? 'LIPSYNC_CREATE_FAILED', error: String(e?.message ?? e) });
        }
      }
      const mLsJob = path.match(/^\/api\/lipsync\/jobs\/([^/]+)$/);
      if (mLsJob && req.method === 'GET') {
        const j = (deps.lipsync?.get ?? getLipSyncJob)(mLsJob[1]);
        return j ? json(res, 200, j) : json(res, 404, { code: 'JOB_NOT_FOUND', error: '任务不存在' });
      }
      if (mLsJob && req.method === 'DELETE') {
        const ok = (deps.lipsync?.cancel ?? cancelLipSyncJob)(mLsJob[1]);
        return ok ? json(res, 200, { canceled: mLsJob[1] }) : json(res, 404, { code: 'JOB_NOT_CANCELABLE', error: '任务不存在或已结束' });
      }

      if (path === '/api/mix/project' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const entry = buildMixProject({ title: body.title, aspect: body.aspect === '16:9' ? '16:9' : '9:16', clips: Array.isArray(body.clips) ? body.clips : [] });
          return json(res, 201, { id: entry.id, version: entry.version, name: entry.name, aspect: entry.doc.project.aspect });
        } catch (e: any) {
          return json(res, e?.http ?? 400, { code: e?.code ?? 'MIX_FAILED', error: String(e?.message ?? e) });
        }
      }

      if (path === '/api/new-project' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const { entry, sentences, warnings } = await createProject({
            aspect: body.aspect === '16:9' ? '16:9' : '9:16',
            script: String(body.script ?? ''),
            voice: typeof body.voice === 'string' ? body.voice : undefined,
            style: body.style === 'avatar' ? 'avatar' : body.style === 'talking' ? 'talking' : body.style === 'pip' ? 'pip' : 'cards',
            broll: body.broll === true,
            brollInterval: body.brollInterval != null ? Number(body.brollInterval) : undefined,
            brollMinSec: body.brollMinSec != null ? Number(body.brollMinSec) : undefined,
            brollMaxRatio: body.brollMaxRatio != null ? Number(body.brollMaxRatio) : undefined,
            speakerDetect: body.speakerDetect !== false,
            visualSpeaker: body.visualSpeaker === true,
            jcutSec: body.jcutSec != null ? Number(body.jcutSec) : 0,
            ...(body.style === 'avatar' ? { avatarSrc: String(body.avatarSrc ?? ''), avatarConsentId: String(body.avatarConsentId ?? ''), avatarProvider: body.avatarProvider ? String(body.avatarProvider) : undefined, avatarMaxSec: body.avatarMaxSec != null ? Number(body.avatarMaxSec) : undefined } : {}),
          });
          return json(res, 201, { id: entry.id, version: entry.version, sentences: sentences.length, aspect: entry.doc.project.aspect, speakers: (entry.doc.items as any[]).filter((i) => i.reason?.startsWith('speaker:')).length, warnings });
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
        try {
          const e = createDoc(body.doc ?? body);
          const g = checkDocument(e.doc);
          return json(res, 201, { ...shape(e), compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount } });
        } catch (err: any) {
          // 文档校验失败是调用方的问题 → 400（原来 ZodError 冒到外层变 500 INTERNAL）
          return json(res, 400, { code: 'INVALID_DOCUMENT', error: String(err?.message ?? err).slice(0, 500) });
        }
      }

      const mVersions = path.match(/^\/api\/doc\/([^/]+)\/versions$/);
      if (mVersions && req.method === 'GET') {
        if (!getDoc(mVersions[1])) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        return json(res, 200, { id: mVersions[1], versions: listVersions(mVersions[1]) });
      }

      // ---- 时间轴命令 ----
      const mCmd = path.match(/^\/api\/doc\/([^/]+)\/(split|ripple-delete|insert|undo|reorder|duplicate|batch-delete|batch-duplicate|add-template|apply-template|set-kind|add-transition-sfx|add-bgm|set-transition|apply-jcut|toggle-bilingual|set-bilingual-batch|apply-sentence-styles|apply-highlights|toggle-karaoke|apply-caption-animation|move-item|delete-sentence|delete-word|update-transcript-text|split-audio|delete-audio|duplicate-audio|apply-lcut)$/);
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
            const target = (e.doc.items as any[]).find((i) => i.id === String(body.itemId ?? ''));
            const r = target?.type === 'audio'
              ? splitAudioAt(e.doc, target.id, Number(body.localFrame))
              : splitAt(e.doc, String(body.itemId ?? ''), Number(body.localFrame));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'split-audio') {
            const r = splitAudioAt(e.doc, String(body.itemId ?? ''), Number(body.localFrame));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'delete-audio') {
            const r = deleteAudio(e.doc, String(body.itemId ?? ''));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'duplicate-audio') {
            const r = duplicateAudio(e.doc, String(body.itemId ?? ''));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'apply-lcut') {
            const r = applyLCut(e.doc, body.lcut != null ? Number(body.lcut) : 0.3);
            next = r.doc;
            changed = r.changed;
            (next as any)._count = r.count;
          } else if (cmd === 'move-item') {
            const r = moveItem(e.doc, String(body.itemId ?? ''), Number(body.from ?? 0));
            next = r.doc;
            changed = r.changed;
          } else if (cmd === 'delete-sentence') {
            const r = deleteSentence(e.doc, String(body.shotId ?? ''));
            next = r.doc;
            changed = r.changed;
            (next as any)._text = r.text;
          } else if (cmd === 'delete-word') {
            const r = deleteWord(e.doc, String(body.shotId ?? ''), Number(body.wordIndex));
            next = r.doc;
            changed = r.changed;
            (next as any)._word = r.word;
          } else if (cmd === 'update-transcript-text') {
            const r = updateTranscriptText(e.doc, String(body.shotId ?? ''), String(body.text ?? ''));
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
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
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
          'Content-Disposition': `attachment; filename="${mSrt[1].replace(/[^a-zA-Z0-9_.-]/g, '_')}.srt"`,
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
            'X-Draft-Warnings': encodeURIComponent(JSON.stringify(r.warnings.slice(0, 20))),
          });
          return res.end(r.zip);
        } catch (err: any) {
          return json(res, 500, { code: 'JY_EXPORT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mFcp = path.match(/^\/api\/doc\/([^/]+)\/export\/fcp7$/);
      if (mFcp && req.method === 'POST') {
        const e = getDoc(mFcp[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        try {
          const r = exportFcp7(mFcp[1], e.doc);
          res.writeHead(200, {
            'Content-Type': 'application/xml; charset=utf-8',
            'Content-Disposition': `attachment; filename="${r.name}"`,
            'Content-Length': String(Buffer.byteLength(r.xml)),
            'X-Export-Stats': JSON.stringify(r.stats),
            'X-Export-Warnings': encodeURIComponent(JSON.stringify(r.warnings.slice(0, 20))),
          });
          return res.end(r.xml);
        } catch (err: any) {
          return json(res, 500, { code: 'FCP7_EXPORT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mChat = path.match(/^\/api\/doc\/([^/]+)\/chat$/);
      if (mChat && req.method === 'POST') {
        const e = getDoc(mChat[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        const message = String(body.message ?? '').trim();
        if (!message) return json(res, 400, { code: 'BAD_CHAT', error: 'message 不能为空' });
        if (body.baseVersion != null && Number(body.baseVersion) !== e.version) {
          return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        }
        try {
          const parsed = await (deps.chatParse ?? parseChatMessage)(message, e.doc, {
            currentShotId: typeof body.currentShotId === 'string' ? body.currentShotId : undefined,
            llm: body.llm !== false,
          });
          if (parsed.kind === 'clarify') {
            return json(res, 200, { reply: parsed.question, clarify: true, needsConfirm: false });
          }
          if (parsed.intent.action === 'clarify') {
            return json(res, 200, { reply: parsed.intent.question, clarify: true, needsConfirm: false });
          }
          const intent = parsed.intent;
          if (intent.action === 'render') {
            return json(res, 200, {
              reply: `将开始出片${intent.withoutCaptions ? '（无字版）' : ''}，确认后执行。`,
              intent, confidence: parsed.confidence, source: parsed.source, needsConfirm: true, baseVersion: e.version,
              preview: { summary: '开始出片', changed: [], ranges: [] },
            });
          }
          if (intent.action === 'undo') {
            return json(res, 200, {
              reply: '将撤销上一步，确认后执行。', intent, confidence: parsed.confidence, source: parsed.source,
              needsConfirm: true, baseVersion: e.version, preview: { summary: '撤销上一步', changed: [], ranges: [] },
            });
          }
          const out = await executeIntent(e.doc, intent, { dryRun: true });
          return json(res, 200, {
            reply: out.summary,
            intent,
            confidence: parsed.confidence,
            source: parsed.source,
            needsConfirm: true,
            baseVersion: e.version,
            preview: { summary: out.summary, changed: out.changed, ranges: out.affected, sideEffect: !!out.sideEffect },
          });
        } catch (err: any) {
          return json(res, 422, { code: 'CHAT_PLAN_FAILED', error: String(err?.message ?? err) });
        }
      }

      const mChatApply = path.match(/^\/api\/doc\/([^/]+)\/chat\/apply$/);
      if (mChatApply && req.method === 'POST') {
        const e = getDoc(mChatApply[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const body = await readBody(req);
        if (!Number.isInteger(body.baseVersion)) return json(res, 400, { code: 'BAD_OP', error: '缺少 baseVersion' });
        if (body.baseVersion !== e.version) {
          return json(res, 409, { code: 'VERSION_CONFLICT', error: `版本冲突：base=${body.baseVersion} 当前=${e.version}` });
        }
        const parsed = Intent.safeParse(body.intent);
        if (!parsed.success) {
          return json(res, 400, { code: 'BAD_INTENT', error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('；') });
        }
        const intent = parsed.data;
        try {
          if (intent.action === 'clarify') return json(res, 400, { code: 'BAD_INTENT', error: 'clarify 不能应用' });
          if (intent.action === 'render') {
            const g = checkDocument(e.doc);
            if (g.blocked) {
              return json(res, 422, {
                code: 'COMPLIANCE_BLOCK',
                error: `有 ${g.blockCount} 处违规词未处理；先改完再出片`,
                hits: g.hits.map((h) => ({ itemId: h.itemId, where: h.where, word: h.word, suggest: h.suggest })),
              });
            }
            const job = enqueueRender(e.id, e.version, e.doc, { withoutCaptions: intent.withoutCaptions === true });
            return json(res, 202, { jobId: job.id, version: e.version, reply: `已开始出片（${job.id}）` });
          }
          if (intent.action === 'undo') {
            const u = undoDoc(e.id, e.version);
            const g = checkDocument(u.doc);
            return json(res, 200, {
              version: u.version, changed: [], reply: '已撤销上一步',
              compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount },
            });
          }
          const out = await executeIntent(e.doc, intent, { dryRun: false });
          const nextDoc: any = { ...out.doc, meta: { ...(out.doc.meta ?? {}), lastEditSource: 'chat' } };
          validateDocument(nextDoc);
          const saved = replaceDoc(e.id, nextDoc);
          const g = checkDocument(saved.doc);
          return json(res, 200, {
            version: saved.version,
            changed: out.changed,
            affected: out.affected,
            reply: out.summary,
            compliance: { blocked: g.blocked, blockCount: g.blockCount, warnCount: g.warnCount },
          });
        } catch (err: any) {
          return json(res, err?.http ?? 422, { code: 'CHAT_APPLY_FAILED', error: String(err?.message ?? err) });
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

      // B-roll 候选与缩略图
      const mBrollThumb = path.match(/^\/api\/broll\/thumb\/(.+)$/);
      if (mBrollThumb && req.method === 'GET') {
        const f = thumbFile(decodeURIComponent(mBrollThumb[1]));
        if (!f) return json(res, 404, { code: 'THUMB_NOT_FOUND', error: '缩略图不存在' });
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600' });
        return createReadStream(f).pipe(res);
      }

      const mBrollPreview = path.match(/^\/api\/broll\/preview\/(.+)$/);
      if (mBrollPreview && req.method === 'GET') {
        const id = decodeURIComponent(mBrollPreview[1]);
        const cat = await loadCatalog();
        const item = cat.items.find((x) => x.id === id);
        if (!item?.localPath || !existsSync(item.localPath)) return json(res, 404, { code: 'PREVIEW_NOT_FOUND', error: '预览素材不存在' });
        const st = statSync(item.localPath);
        const range = String(req.headers.range ?? '');
        const m = range.match(/^bytes=(\d*)-(\d*)$/);
        if (m) {
          const start = m[1] ? Number(m[1]) : 0;
          const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
          if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
          res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'max-age=3600' });
          return createReadStream(item.localPath, { start, end }).pipe(res);
        }
        res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': String(st.size), 'Accept-Ranges': 'bytes', 'Cache-Control': 'max-age=3600' });
        return createReadStream(item.localPath).pipe(res);
      }

      const mBrollCand = path.match(/^\/api\/doc\/([^/]+)\/broll\/candidates$/);
      if (mBrollCand && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mBrollCand[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const items = e.doc.items as any[];
        const shot = items.find((i) => i.id === String(body.shotId ?? ''));
        if (!shot) return json(res, 404, { code: 'SHOT_NOT_FOUND', error: '镜头不存在' });
        const cap = items.find((i) => i.type === 'caption' && i.from === shot.from);
        const cardText = [shot.params?.title, ...(shot.params?.lines ?? []).map((l: any) => l.text), ...(Array.isArray(shot.card?.items) ? shot.card.items : [])].filter(Boolean).join(' ');
        const shotText = `${cap?.cues?.[0]?.text ?? ''} ${cardText}`.trim() || String(shot.narration ?? '');
        const text = String(body.query ?? '').trim() || shotText;
        try {
          const candidates = await brollCandidates(text, 3);
          const top = candidates[0]?.cos ?? 0;
          const second = candidates[1]?.cos ?? 0;
          const confidence = top >= 0.45 && top - second >= 0.03 ? 'high' : top >= 0.35 ? 'medium' : 'low';
          return json(res, 200, { candidates, text, shotText, confidence });
        } catch (e: any) {
          return json(res, 500, { code: 'BROLL_CANDIDATES_FAILED', error: String(e?.message ?? e).slice(0, 300) });
        }
      }

      const mBrollPreviewDoc = path.match(/^\/api\/doc\/([^/]+)\/broll\/preview$/);
      if (mBrollPreviewDoc && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mBrollPreviewDoc[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.id === String(body.shotId ?? ''));
        if (!shot) return json(res, 404, { code: 'SHOT_NOT_FOUND', error: '镜头不存在' });
        const cat = await loadCatalog();
        const item = cat.items.find((x) => x.id === String(body.candidateId ?? ''));
        if (!item?.localPath || !existsSync(item.localPath)) return json(res, 422, { code: 'BROLL_ASSET_MISSING', error: '候选素材不在 NAS 本地' });
        let tempId = '';
        try {
          const put = putAssetFromFile(item.localPath, 'broll', 'mp4');
          const aid = `broll_preview_${String(item.id).replace(/[^a-zA-Z0-9_]/g, '_')}`;
          const tmp: any = structuredClone(e.doc);
          const asset = { id: aid, hash: put.hash, type: 'video', url: put.src, durationSec: item.durationSec, width: item.width, height: item.height, orientation: item.orientation, mime: 'video/mp4', sizeBytes: put.sizeBytes, provenance: { source: 'library', aiGenerated: !!item.aiGeneratedLook } };
          const bg = { id: `bg_${aid}`, type: 'video', track: 't_bg', from: shot.from, durationInFrames: shot.durationInFrames, assetId: aid, src: put.src, trimIn: 0, fit: 'cover', muted: true };
          tmp.assets[aid] = asset;
          const shotIdx = tmp.items.findIndex((i: any) => i.id === shot.id);
          const mode = body.mode === 'pip' ? 'pip' : body.mode === 'still' ? 'still' : shot.kind === 'talking' ? 'cutaway' : 'background';
          if (mode === 'still') {
            const stillFile = ensureCandidateStill(item);
            if (!stillFile) throw Object.assign(new Error('候选静帧不可用'), { http: 422, code: 'BROLL_STILL_MISSING' });
            const still = putStillFromFile(stillFile.file);
            tmp.items[shotIdx] = { ...shot, kind: 'still_kenburns', params: { src: still.src, zoomFrom: 1, zoomTo: 1.07 }, reason: 'broll:still' };
          } else if (mode === 'pip') {
            const thumb = ensureCandidateThumb(item);
            if (!thumb) throw Object.assign(new Error('候选缩略图不可用'), { http: 422, code: 'BROLL_THUMB_MISSING' });
            const still = putStillFromFile(thumb);
            tmp.items[shotIdx] = { ...shot, kind: 'pip', params: { src: shot.params?.src ?? '', bg: still.src, corner: 'br', size: 0.34, radius: 999, dim: 0.18, startFromSec: shot.params?.startFromSec ?? 0 }, reason: 'broll:pip' };
          } else if (mode === 'cutaway') {
            tmp.items[shotIdx] = { ...shot, kind: 'broll', params: { src: put.src, fit: 'cover', dim: 0.3, startFromSec: 0, clipDurSec: item.durationSec, loop: false }, reason: 'broll:manual' };
          } else {
            const idx = tmp.items.findIndex((i: any) => i.track === 't_bg' && i.from === shot.from && (i.type === 'video' || i.type === 'image'));
            if (idx >= 0) tmp.items[idx] = bg; else tmp.items.push(bg);
            if (!tmp.tracks.some((t: any) => t.id === 't_bg')) tmp.tracks.push({ id: 't_bg', type: 'video', z: 5, hidden: false, muted: true });
          }
          const temp = createDoc(tmp);
          tempId = temp.id;
          const f = Math.min(shot.durationInFrames - 1, Math.round((e.doc.project.fps ?? 30) * 0.5));
          const file = await renderDocStill(tempId, shot.from + f, { scale: 0.5 });
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
          createReadStream(file).pipe(res);
        } catch (err: any) {
          json(res, err?.http ?? 500, { code: err?.code ?? 'BROLL_PREVIEW_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        } finally {
          if (tempId) deleteDoc(tempId, { trash: false });
        }
        return;
      }

      const mBrollApply = path.match(/^\/api\/doc\/([^/]+)\/broll\/apply$/);
      if (mBrollApply && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mBrollApply[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.id === String(body.shotId ?? ''));
        if (!shot) return json(res, 404, { code: 'SHOT_NOT_FOUND', error: '镜头不存在' });
        const cat = await loadCatalog();
        const item = cat.items.find((x) => x.id === String(body.candidateId ?? ''));
        if (!item?.localPath || !existsSync(item.localPath)) return json(res, 422, { code: 'BROLL_ASSET_MISSING', error: '候选素材不在 NAS 本地' });
        try {
          const put = putAssetFromFile(item.localPath, 'broll', 'mp4');
          const aid = `broll_${String(item.id).replace(/[^a-zA-Z0-9_]/g, '_')}`;
          const asset = { id: aid, hash: put.hash, type: 'video', url: put.src, durationSec: item.durationSec, width: item.width, height: item.height, orientation: item.orientation, mime: 'video/mp4', sizeBytes: put.sizeBytes, provenance: { source: 'library', aiGenerated: !!item.aiGeneratedLook } };
          const bg = { id: `bg_${aid}`, type: 'video', track: 't_bg', from: shot.from, durationInFrames: shot.durationInFrames, assetId: aid, src: put.src, trimIn: 0, fit: 'cover', muted: true };
          const ops: any[] = [{ op: 'set', path: `/assets/${aid}`, value: asset }];
          const shotIdx = (e.doc.items as any[]).findIndex((i) => i.id === shot.id);
          const mode = body.mode === 'pip' ? 'pip' : body.mode === 'still' ? 'still' : shot.kind === 'talking' ? 'cutaway' : 'background';
          if (mode === 'still') {
            const stillFile = ensureCandidateStill(item);
            if (!stillFile) throw Object.assign(new Error('候选静帧不可用'), { http: 422, code: 'BROLL_STILL_MISSING' });
            const still = putStillFromFile(stillFile.file);
            const stillItem = { ...shot, kind: 'still_kenburns', params: { src: still.src, zoomFrom: 1, zoomTo: 1.07 }, reason: 'broll:still' };
            ops.push({ op: 'set', path: `/items/${shotIdx}`, value: stillItem });
          } else if (mode === 'pip') {
            const thumb = ensureCandidateThumb(item);
            if (!thumb) throw Object.assign(new Error('候选缩略图不可用'), { http: 422, code: 'BROLL_THUMB_MISSING' });
            const still = putStillFromFile(thumb);
            const pip = { ...shot, kind: 'pip', params: { src: shot.params?.src ?? '', bg: still.src, corner: 'br', size: 0.34, radius: 999, dim: 0.18, startFromSec: shot.params?.startFromSec ?? 0 }, reason: 'broll:pip' };
            ops.push({ op: 'set', path: `/items/${shotIdx}`, value: pip });
          } else if (mode === 'cutaway') {
            // 全屏口播会盖住 t_bg；直接切成 B-roll 切镜，音频轨不动。
            const cut = { ...shot, kind: 'broll', params: { src: put.src, fit: 'cover', dim: 0.3, startFromSec: 0, clipDurSec: item.durationSec, loop: false }, reason: 'broll:manual' };
            ops.push({ op: 'set', path: `/items/${shotIdx}`, value: cut });
          } else {
            const idx = (e.doc.items as any[]).findIndex((i) => i.track === 't_bg' && i.from === shot.from && (i.type === 'video' || i.type === 'image'));
            if (idx >= 0) ops.push({ op: 'set', path: `/items/${idx}`, value: bg });
            else ops.push({ op: 'append', path: '/items', value: bg });
            if (!(e.doc.tracks as any[]).some((t) => t.id === 't_bg')) ops.push({ op: 'append', path: '/tracks', value: { id: 't_bg', type: 'video', z: 5, hidden: false, muted: true } });
          }
          const r = patchDoc(e.id, e.version, ops);
          return json(res, 200, { version: r.version, assetId: aid, src: put.src, mode });
        } catch (err: any) {
          return json(res, err?.http ?? 400, { code: err?.code ?? 'BROLL_APPLY_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mAutoBroll = path.match(/^\/api\/doc\/([^/]+)\/auto-broll-plan$/);
      if (mAutoBroll && req.method === 'POST') {
        const e = getDoc(mAutoBroll[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        try {
          return json(res, 200, { proposals: await planAutoBroll(e.doc, { max: 4 }) });
        } catch (err: any) {
          return json(res, 500, { code: 'AUTO_BROLL_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mApplyAutoBroll = path.match(/^\/api\/doc\/([^/]+)\/auto-broll-apply$/);
      if (mApplyAutoBroll && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mApplyAutoBroll[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const cat = await loadCatalog();
        const ops: any[] = [];
        let applied = 0;
        for (const p of Array.isArray(body.proposals) ? body.proposals : []) {
          const shot = (e.doc.items as any[]).find((i) => i.id === String(p.shotId ?? ''));
          if (!shot || shot.kind !== 'talking') continue;
          const item = cat.items.find((x) => x.id === String(p.candidateId ?? ''));
          if (!item?.localPath || !existsSync(item.localPath)) continue;
          const put = putAssetFromFile(item.localPath, 'broll', 'mp4');
          const aid = `broll_${String(item.id).replace(/[^a-zA-Z0-9_]/g, '_')}`;
          ops.push({ op: 'set', path: `/assets/${aid}`, value: { id: aid, hash: put.hash, type: 'video', url: put.src, durationSec: item.durationSec, width: item.width, height: item.height, orientation: item.orientation, mime: 'video/mp4', sizeBytes: put.sizeBytes, provenance: { source: 'library', aiGenerated: !!item.aiGeneratedLook } } });
          const idx = (e.doc.items as any[]).findIndex((i) => i.id === shot.id);
          ops.push({ op: 'set', path: `/items/${idx}`, value: { ...shot, kind: 'broll', params: { src: put.src, fit: 'cover', dim: 0.3, startFromSec: 0, clipDurSec: item.durationSec, loop: false }, reason: 'auto-broll' } });
          applied++;
        }
        if (!applied) return json(res, 400, { code: 'NO_PROPOSAL', error: '没有可应用的提案' });
        try {
          const r = patchDoc(e.id, e.version, ops);
          return json(res, 200, { version: r.version, applied });
        } catch (err: any) {
          return json(res, err?.http ?? 400, { code: err?.code ?? 'AUTO_BROLL_APPLY_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mBgmDuck = path.match(/^\/api\/doc\/([^/]+)\/bgm-duck$/);
      if (mBgmDuck && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mBgmDuck[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        try {
          const r = duckBgm(e.doc, { low: Number(body.low ?? 0.04), high: Number(body.high ?? 0.1), fadeSec: Number(body.fadeSec ?? 0.08) });
          if (!r.segments) return json(res, 400, { code: 'NO_BGM', error: '没有 BGM 或人声轨' });
          const next = replaceDoc(e.id, r.doc);
          return json(res, 200, { version: next.version, segments: r.segments });
        } catch (err: any) {
          return json(res, 500, { code: 'BGM_DUCK_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mAutoAudio = path.match(/^\/api\/doc\/([^/]+)\/auto-audio$/);
      if (mAutoAudio && req.method === 'POST') {
        const e = getDoc(mAutoAudio[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        try {
          const body = await readBody(req);
          const k = Number.isFinite(Number(body?.volume)) ? Number(body.volume) : 0.1;
          const tracks = await getMusicCatalog();
          const totalSec = (e.doc.items as any[]).reduce((a, it) => Math.max(a, it.from + it.durationInFrames), 0) / (e.doc.project.fps || 30);
          const track = tracks.find((t) => t.durationSec >= Math.min(totalSec, 60)) ?? tracks[0];
          if (!track) return json(res, 400, { code: 'NO_MUSIC', error: '没有可用配乐' });
          const file = await ensureBgmFile(track);
          let next: any = addBgm(e.doc, { id: track.id, src: file.src, durationSec: file.durationSec }, { volume: k }).doc;
          const sfx = addTransitionSfx(next, { volume: 0.4 });
          next = sfx.doc;
          const r = replaceDoc(e.id, next);
          return json(res, 200, { version: r.version, bgm: track.id, title: track.title, cuts: sfx.added });
        } catch (err: any) {
          return json(res, 500, { code: 'AUTO_AUDIO_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mAutoTransition = path.match(/^\/api\/doc\/([^/]+)\/auto-transition$/);
      if (mAutoTransition && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mAutoTransition[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const planned = planAutoTransitions(e.doc, { style: body.style === 'dynamic' ? 'dynamic' : 'soft', max: Number(body.max ?? 8) });
        if (body.dryRun === true) return json(res, 200, { proposals: planned.proposals, dryRun: true });
        if (!planned.proposals.length) return json(res, 200, { proposals: [], version: e.version });
        const next = replaceDoc(e.id, planned.doc);
        return json(res, 200, { proposals: planned.proposals, version: next.version });
      }

      const mNormCap = path.match(/^\/api\/doc\/([^/]+)\/normalize-captions$/);
      if (mNormCap && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mNormCap[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const maxChars = Math.max(6, Math.min(20, Number(body.maxChars ?? 12)));
        const r = normalizeCaptionDoc(e.doc, maxChars);
        const next = replaceDoc(e.id, r.doc);
        return json(res, 200, { version: next.version, changed: r.changed, cues: r.cues, maxChars });
      }

      const mRemoveSilence = path.match(/^\/api\/doc\/([^/]+)\/remove-silence$/);
      if (mRemoveSilence && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mRemoveSilence[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.type === 'composite' && i.kind === 'talking');
        const src = shot?.params?.sourceAssetId ? (e.doc.assets as any)?.[shot.params.sourceAssetId]?.url : shot?.params?.src;
        const file = src ? join(ROOT, 'data', String(src)) : '';
        if (!file || !existsSync(file)) return json(res, 404, { code: 'SOURCE_NOT_FOUND', error: '找不到口播源文件' });
        try {
          const db = Number(body.thresholdDb ?? -25);
          const minDur = Number(body.minDuration ?? 0.2);
          const proc = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-af', `silencedetect=noise=${db}dB:d=${minDur}`, '-f', 'null', '-'], { encoding: 'utf8', timeout: 180_000 });
          const ranges = parseSilenceLog(`${proc.stderr ?? ''}\n${proc.stdout ?? ''}`);
          if (!ranges.length) return json(res, 200, { ranges: [], removedSec: 0, changed: 0, message: '没有检测到可切除静音' });
          const r = removeSilence(e.doc, ranges);
          if (body.dryRun === true) return json(res, 200, { ranges, removedSec: r.removedSec, changed: r.changed.length, dryRun: true });
          const next = replaceDoc(e.id, r.doc);
          return json(res, 200, { version: next.version, ranges, removedSec: r.removedSec, changed: r.changed.length });
        } catch (err: any) {
          const ranges = parseSilenceLog(String(err?.stderr ?? ''));
          if (ranges.length) {
            const r = removeSilence(e.doc, ranges);
            if (body.dryRun === true) return json(res, 200, { ranges, removedSec: r.removedSec, changed: r.changed.length, dryRun: true });
            const next = replaceDoc(e.id, r.doc);
            return json(res, 200, { version: next.version, ranges, removedSec: r.removedSec, changed: r.changed.length });
          }
          return json(res, 500, { code: 'REMOVE_SILENCE_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mPrecut = path.match(/^\/api\/doc\/([^/]+)\/precut-silence$/);
      if (mPrecut && req.method === 'POST') {
        const e = getDoc(mPrecut[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.type === 'composite' && i.kind === 'talking');
        const src = shot?.params?.sourceAssetId ? (e.doc.assets as any)?.[shot.params.sourceAssetId]?.url : shot?.params?.src;
        const file = src ? join(ROOT, 'data', String(src)) : '';
        if (!file || !existsSync(file)) return json(res, 404, { code: 'SOURCE_NOT_FOUND', error: '找不到口播源文件' });
        try {
          const db = Number((await readBody(req)).thresholdDb ?? -25);
          const proc = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-af', `silencedetect=noise=${db}dB:d=0.2`, '-f', 'null', '-'], { encoding: 'utf8', timeout: 240_000 });
          const ranges = parseSilenceLog(`${proc.stderr ?? ''}\n${proc.stdout ?? ''}`);
          if (!ranges.length) return json(res, 200, { ranges: [], message: '没有检测到静音' });
          const totalSec = (e.doc.items as any[]).reduce((a, it) => Math.max(a, (it.from + it.durationInFrames) / e.doc.project.fps), 0);
          const cut = cutSourceSilence(file, ranges, totalSec);
          const rebuilt = rebuildAfterSourceCut(e.doc, ranges, cut.src, cut.assetId, cut.durationSec);
          const next = createDoc(rebuilt);
          return json(res, 200, { docId: next.id, version: next.version, src: cut.src, durationSec: cut.durationSec, ranges: ranges.length });
        } catch (err: any) {
          return json(res, 500, { code: 'PRECUT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mSilence = path.match(/^\/api\/doc\/([^/]+)\/silence-plan$/);
      if (mSilence && req.method === 'POST') {
        const e = getDoc(mSilence[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.type === 'composite' && i.kind === 'talking');
        const src = shot?.params?.sourceAssetId ? (e.doc.assets as any)?.[shot.params.sourceAssetId]?.url : shot?.params?.src;
        const file = src ? join(ROOT, 'data', String(src)) : '';
        if (!file || !existsSync(file)) return json(res, 404, { code: 'SOURCE_NOT_FOUND', error: '找不到口播源文件' });
        try {
          const proc = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-25dB:d=0.20', '-f', 'null', '-'], { encoding: 'utf8', timeout: 180_000 });
          const ranges = parseSilenceLog(`${proc.stderr ?? ''}\n${proc.stdout ?? ''}`);
          return json(res, 200, { file: src, ranges, summary: summarizeSilence(ranges) });
        } catch (err: any) {
          // ffmpeg 把日志写 stderr；execFileSync 失败时也带 stderr
          const log = String(err?.stderr ?? '');
          const ranges = parseSilenceLog(log);
          if (ranges.length) return json(res, 200, { file: src, ranges, summary: summarizeSilence(ranges) });
          return json(res, 500, { code: 'SILENCE_DETECT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      if (path === '/api/batch/material-pool' && req.method === 'GET') {
        const dir = join(dataRoot(), 'assets', 'broll');
        if (!existsSync(dir)) return json(res, 200, { assets: [] });
        const cat = await loadCatalog();
        const byBase = new Map<string, any>();
        for (const it of cat.items) if (it.localPath) byBase.set(it.localPath.split('/').pop()!, it);
        const assets = readdirSync(dir)
          .filter((f) => /\.(mp4|mov|webm|m4v)$/i.test(f))
          .slice(0, 120)
          .map((f) => {
            const hit = byBase.get(f);
            return { id: `assets/broll/${f}`, label: (hit?.topics ?? []).slice(0, 3).join(' / ') || f.replace(/\.[^.]+$/, ''), url: `assets/broll/${f}` };
          });
        return json(res, 200, { assets });
      }

      const mBatchPlan = path.match(/^\/api\/batch\/matrix\/plan$/);
      if (mBatchPlan && req.method === 'POST') {
        const body = await readBody(req);
        const base = body.baseDocId ? getDoc(String(body.baseDocId))?.doc : body.baseDoc;
        if (!base) return json(res, 404, { code: 'BASE_DOC_NOT_FOUND', error: '找不到基准文档' });
        const planned = planMatrix({ slots: body.slots ?? [], count: Number(body.count ?? 10), seed: Number(body.seed ?? 42), groups: body.groups ?? [] });
        return json(res, 200, { total: planned.total, variants: planned.variants, dryRun: true });
      }

      const mBatchCreate = path.match(/^\/api\/batch\/matrix\/create$/);
      if (mBatchCreate && req.method === 'POST') {
        const body = await readBody(req);
        const base = body.baseDocId ? getDoc(String(body.baseDocId))?.doc : body.baseDoc;
        if (!base) return json(res, 404, { code: 'BASE_DOC_NOT_FOUND', error: '找不到基准文档' });
        const planned = planMatrix({ slots: body.slots ?? [], count: Number(body.count ?? 10), seed: Number(body.seed ?? 42), groups: body.groups ?? [] });
        const mats = materializeMatrix(base, planned.variants);
        const created = mats.map((m, i) => {
          const e = createDoc(m.doc);
          if (body.namePrefix) renameDoc(e.id, `${String(body.namePrefix)} ${i + 1}`);
          return { docId: e.id, version: e.version, key: m.key, choices: m.choices, ...(m.group ? { group: m.group } : {}) };
        });
        const batchId = newBatchId();
        const manifest: BatchManifest = { id: batchId, createdAt: new Date().toISOString(), baseDocId: body.baseDocId ? String(body.baseDocId) : undefined, total: planned.total, slots: body.slots ?? [], seed: Number(body.seed ?? 42), priority: Number(body.priority ?? 0), items: created.map((x) => ({ docId: x.docId, key: x.key, choices: x.choices, ...((x as any).group ? { group: (x as any).group } : {}), status: 'created' })) };
        (manifest as any).groups = body.groups ?? [];
        if (body.render !== false) {
          for (const it of manifest.items) {
            const e = getDoc(it.docId);
            if (!e) continue;
            const job = enqueueRender(e.id, e.version, e.doc, { scale: body.quality === '540p' ? 0.5 : body.quality === '720p' ? 2 / 3 : 1, priority: Number(body.priority ?? 0) });
            it.jobId = job.id; it.status = job.status;
          }
        }
        saveBatch(manifest);
        return json(res, 200, { batchId, total: planned.total, created, manifest });
      }

      if (path === '/api/batches' && req.method === 'GET') return json(res, 200, { batches: listBatches() });

      const mBatch = path.match(/^\/api\/batch\/([^/]+)$/);
      if (mBatch && req.method === 'GET') {
        const b = getBatch(mBatch[1]); if (!b) return json(res, 404, { code: 'BATCH_NOT_FOUND', error: '批量任务不存在' });
        const synced = syncBatch(b);
        return json(res, 200, { batch: synced.batch, summary: synced.summary });
      }
      const mBatchRetry = path.match(/^\/api\/batch\/([^/]+)\/retry$/);
      if (mBatchRetry && req.method === 'POST') {
        const b = getBatch(mBatchRetry[1]); if (!b) return json(res, 404, { code: 'BATCH_NOT_FOUND', error: '批量任务不存在' });
        let n = 0;
        for (const it of b.items) {
          if (it.status === 'done' || it.status === 'rendering' || it.status === 'queued') continue;
          const e = getDoc(it.docId); if (!e) continue;
          const job = enqueueRender(e.id, e.version, e.doc, { scale: 0.5, priority: Number(b.priority ?? 0) }); it.jobId = job.id; it.status = job.status; it.error = undefined; n++;
        }
        saveBatch(b); return json(res, 200, { retried: n, batch: b });
      }
      const mBatchManifest = path.match(/^\/api\/batch\/([^/]+)\/manifest$/);
      if (mBatchManifest && req.method === 'GET') { const b = getBatch(mBatchManifest[1]); if (!b) return json(res, 404, { code: 'BATCH_NOT_FOUND', error: '批量任务不存在' }); return json(res, 200, b); }

      const mDataShot = path.match(/^\/api\/doc\/([^/]+)\/data-shot$/);
      if (mDataShot && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mDataShot[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const shot = (e.doc.items as any[]).find((i) => i.id === String(body.shotId ?? ''));
        if (!shot) return json(res, 404, { code: 'SHOT_NOT_FOUND', error: '镜头不存在' });
        const type = body.type === 'datacard' ? 'datacard' : 'chart';
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const clean = rows.map((r: any) => ({ label: String(r.label ?? '').trim(), value: Number(r.value), unit: String(r.unit ?? '').trim() })).filter((r: any) => r.label && Number.isFinite(r.value));
        if (clean.length < 2) return json(res, 400, { code: 'BAD_DATA', error: '至少需要两条有 label/value 的数据' });
        const idx = (e.doc.items as any[]).findIndex((i) => i.id === shot.id);
        const title = String(body.title ?? '').trim() || '数据';
        const params = type === 'chart'
          ? { title, type: 'bar', unit: clean[0].unit, series: clean.map((r: any) => ({ label: r.label, value: r.value })) }
          : { title, items: clean };
        const ops: any[] = [{ op: 'set', path: `/items/${idx}`, value: { ...shot, kind: type, params, reason: 'manual:data' } }];
        const ci = (e.doc.items as any[]).findIndex((i) => i.type === 'caption' && i.from === shot.from);
        if (ci >= 0) ops.push({ op: 'remove', path: `/items/${ci}` });
        try {
          const r = patchDoc(e.id, e.version, ops);
          return json(res, 200, { version: r.version, type, count: clean.length });
        } catch (err: any) {
          return json(res, err?.http ?? 400, { code: err?.code ?? 'DATA_SHOT_FAILED', error: String(err?.message ?? err).slice(0, 300) });
        }
      }

      const mPlanShots = path.match(/^\/api\/doc\/([^/]+)\/plan-shots$/);
      if (mPlanShots && req.method === 'POST') {
        const body = await readBody(req);
        const e = getDoc(mPlanShots[1]);
        if (!e) return json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
        const planned = planTalkingShots(e.doc);
        if (body.dryRun === true) return json(res, 200, { changes: planned.changes, dryRun: true });
        if (!planned.changes.length) return json(res, 200, { changes: [], version: e.version });
        const next = replaceDoc(e.id, planned.doc);
        return json(res, 200, { changes: planned.changes, version: next.version });
      }

      const mDoc = path.match(/^\/api\/doc\/([^/]+)$/);
      if (mDoc) {
        const id = mDoc[1];
        if (req.method === 'DELETE') {
          const ok = deleteDoc(id);
          return ok ? json(res, 200, { deleted: id, trash: true, restorable: true }) : json(res, 404, { code: 'DOC_NOT_FOUND', error: '文档不存在' });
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
          ...(body.quality === '720p' ? { scale: 2 / 3 } : {}),
          ...(body.quality === '540p' ? { scale: 0.5 } : {}),
          ...(Number.isFinite(Number(body.priority)) ? { priority: Number(body.priority) } : {}),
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
  void initEnhanceJobs();
  startBatchWatcher();
  const server = createApiServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`api listening on http://127.0.0.1:${port}`);
  });
  // 回收站 TTL：启动清一次，之后每小时一次。过期天数 MAICUT_TRASH_KEEP_DAYS（默认 30；<=0 不清）
  try { const n = purgeExpiredTrash(); if (n) console.log(`[trash] 清理过期条目 ${n} 条`); } catch { /* ignore */ }
  setInterval(() => { try { purgeExpiredTrash(); } catch { /* ignore */ } }, 3600_000).unref();
  // 优雅退出：顺手把 8910 上的出帧 worker 整组杀掉，别留孤儿占端口
  for (const sig of ['SIGINT', 'SIGTERM'] as const) {
    process.on(sig, () => {
      try { shutdownStillWorker(); } catch { /* ignore */ }
      server.close();
      process.exit(0);
    });
  }
}
