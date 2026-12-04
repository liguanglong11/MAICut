/**
 * P10 数字人/口型同步（API 适配层）
 *
 * 设计：供应商只负责「createTask → pollTask → video Buffer」，其余由本模块统一处理：
 * 授权校验、成本闸、超时、失败回退（静态人像 + 音频）、产物入库、回流 P1 导入。
 *
 * 当前仓库没有厂商 key，因此默认 provider = fallback（ffmpeg 静态图+音频），
 * 端到端可跑；heygen/did/sync/火山/腾讯为可插拔适配位，配置后实现 create/poll 即可。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { putAssetFromFile } from '../assets/store.js';
import { probeDuration, resolveAssetPath } from '../export/draft.js';
import { ingestVideo, type IngestVideoResult } from '../ingest/video.js';
import { isVideoRetalkConfigured, videoretalkProvider } from './videoretalk.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);

export type LipSyncInput = {
  /** 人像照片/视频（本地路径或 assets/ 相对路径） */
  image?: string;
  imageAssetId?: string;
  /** 音频（TTS 或用户录音） */
  audio?: string;
  audioAssetId?: string;
  consentId: string;
  avatarId?: string;
  voiceId?: string;
  title?: string;
  provider?: string;
  /** 成本上限（美元）；缺省读 LIPSYNC_MAX_COST_USD=5 */
  maxCostUsd?: number;
  /** 不回流 P1（只生成视频资产） */
  ingest?: boolean;
  /** 供应商轮询超时（缺省 env LIPSYNC_TIMEOUT_MS 或 10 分钟） */
  timeoutMs?: number;
};

export type ProviderTask = { taskId: string };
export type ProviderPoll =
  | { status: 'processing'; progress?: number }
  | { status: 'done'; video: Buffer; costUsd?: number }
  | { status: 'failed'; error: string };

export type LipSyncProvider = {
  id: string;
  label: string;
  /** 每分钟估价（美元），用于成本闸 */
  pricePerMinUsd: number;
  create(input: { imageFile: string; audioFile: string; consentId: string }): Promise<ProviderTask>;
  poll(taskId: string): Promise<ProviderPoll>;
};

export type LipSyncJob = {
  id: string;
  status: 'queued' | 'processing' | 'done' | 'failed' | 'canceled';
  provider: string;
  consentId: string;
  avatarId?: string;
  voiceId?: string;
  title?: string;
  progress: number;
  costUsd: number;
  estimateUsd: number;
  fallback: boolean;
  warnings: string[];
  assetId?: string;
  assetSrc?: string;
  docId?: string;
  error?: string;
  createdAt: string;
  startedAt?: string;
  doneAt?: string;
};

class ProviderUnconfigured extends Error {}

function fallbackProvider(): LipSyncProvider {
  return {
    id: 'fallback',
    label: '静态人像回退（无口型同步）',
    pricePerMinUsd: 0,
    async create() { throw new ProviderUnconfigured('fallback provider 不创建远端任务'); },
    async poll() { throw new ProviderUnconfigured('fallback provider 不轮询远端任务'); },
  };
}

function vendorStub(id: string, label: string, price: number): LipSyncProvider {
  return {
    id,
    label,
    pricePerMinUsd: price,
    async create() { throw new ProviderUnconfigured(`${label} 适配位未配置：需要 API key + 可公网访问的素材 URL`); },
    async poll() { throw new ProviderUnconfigured(`${label} 适配位未配置`); },
  };
}

const PROVIDERS: Record<string, LipSyncProvider> = {
  fallback: fallbackProvider(),
  videoretalk: videoretalkProvider,
  heygen: vendorStub('heygen', 'HeyGen', 0.5),
  did: vendorStub('did', 'D-ID', 0.3),
  sync: vendorStub('sync', 'Sync.so', 0.2),
  volcengine: vendorStub('volcengine', '火山引擎数字人', 0.25),
  tencent: vendorStub('tencent', '腾讯云数字人', 0.25),
};

export function getLipSyncProvider(id?: string): LipSyncProvider {
  const key = String(id || process.env.LIPSYNC_PROVIDER || (isVideoRetalkConfigured() ? 'videoretalk' : 'fallback')).toLowerCase();
  return PROVIDERS[key] ?? fallbackProvider();
}

export function listLipSyncProviders(): Array<{ id: string; label: string; pricePerMinUsd: number; configured: boolean }> {
  return Object.values(PROVIDERS).map((p) => ({
    id: p.id,
    label: p.label,
    pricePerMinUsd: p.pricePerMinUsd,
    configured: p.id === 'fallback' ? true : p.id === 'videoretalk' ? isVideoRetalkConfigured() : false,
  }));
}

/** 供应商 create/poll 之外的公共参数 */
export type LipSyncDeps = {
  provider?: LipSyncProvider;
  ingest?: (input: any, deps?: any) => Promise<IngestVideoResult>;
  generateFallback?: (imageFile: string, audioFile: string, audioSec: number, out: string) => string;
  probe?: (file: string) => number | null;
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
  timeoutMs?: number;
};

function resolvePath(src?: string, assetId?: string): string | null {
  const p = src || assetId;
  if (!p) return null;
  return resolveAssetPath(p);
}

/** 默认回退：静态人像循环 + 音频 → mp4（无口型同步，只保证链路可出片） */
export function generateStillFallback(imageFile: string, audioFile: string, audioSec: number, out: string): string {
  const isImage = IMAGE_EXT.has(extname(imageFile).toLowerCase());
  const args = isImage
    ? ['-y', '-v', 'error', '-loop', '1', '-i', imageFile, '-i', audioFile]
    : ['-y', '-v', 'error', '-stream_loop', '-1', '-i', imageFile, '-i', audioFile];
  execFileSync(FFMPEG, [
    ...args,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-t', String(Math.max(0.1, audioSec)), '-shortest', out,
  ], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  return out;
}

let jobSeq = 0;
const jobs = new Map<string, LipSyncJob>();

export function getLipSyncJob(id: string): LipSyncJob | undefined {
  return jobs.get(id);
}
export function listLipSyncJobs(): LipSyncJob[] {
  return [...jobs.values()];
}
export function cancelLipSyncJob(id: string): boolean {
  const j = jobs.get(id);
  if (!j || j.status === 'done' || j.status === 'failed' || j.status === 'canceled') return false;
  j.status = 'canceled';
  j.doneAt = new Date().toISOString();
  j.error = '已取消';
  return true;
}

export type RunResult = { job: LipSyncJob; entry?: IngestVideoResult };

/** 核心：授权 → 成本闸 → 供应商/回退 → 入库 → 回流 P1。同步执行，供 API 后台调用/测试直接调用 */
export async function runLipSync(input: LipSyncInput, deps: LipSyncDeps = {}, opts: { jobId?: string } = {}): Promise<RunResult> {
  const consentId = String(input.consentId ?? '').trim();
  if (!consentId) throw Object.assign(new Error('缺少 consentId：数字人/口型仅限已授权形象'), { code: 'CONSENT_REQUIRED', http: 422 });
  const imageFile = resolvePath(input.image, input.imageAssetId);
  const audioFile = resolvePath(input.audio, input.audioAssetId);
  if (!imageFile) throw Object.assign(new Error('人像文件不存在'), { code: 'IMAGE_NOT_FOUND', http: 422 });
  if (!audioFile) throw Object.assign(new Error('音频文件不存在'), { code: 'AUDIO_NOT_FOUND', http: 422 });
  const audioSec = (deps.probe ?? probeDuration)(audioFile) ?? 0;
  if (!(audioSec > 0)) throw Object.assign(new Error('读不到音频时长'), { code: 'AUDIO_INVALID', http: 422 });

  const provider = deps.provider ?? getLipSyncProvider(input.provider);
  const estimateUsd = +(provider.pricePerMinUsd * (audioSec / 60)).toFixed(4);
  const cap = Number(input.maxCostUsd ?? process.env.LIPSYNC_MAX_COST_USD ?? 5);
  if (provider.id !== 'fallback' && Number.isFinite(cap) && estimateUsd > cap) {
    throw Object.assign(new Error(`成本 ${estimateUsd} USD 超过上限 ${cap} USD（${audioSec.toFixed(1)}s）`), { code: 'COST_LIMIT', http: 422 });
  }

  // VideoRetalk 实测约 10× 实时；长任务默认给足时间，避免 10 分钟白等后回退
  const estSec = provider.id === 'videoretalk' ? audioSec * 10.5 : 0;
  const timeoutMs = deps.timeoutMs ?? input.timeoutMs ?? Number(process.env.LIPSYNC_TIMEOUT_MS ?? Math.max(10 * 60 * 1000, Math.ceil(estSec * 1000) + 120_000));
  const id = opts.jobId ?? `ls_${++jobSeq}`;
  const job: LipSyncJob = {
    id, status: 'processing', provider: provider.id, consentId,
    ...(input.avatarId ? { avatarId: input.avatarId } : {}),
    ...(input.voiceId ? { voiceId: input.voiceId } : {}),
    ...(input.title ? { title: input.title } : {}),
    progress: 0, costUsd: 0, estimateUsd, fallback: provider.id === 'fallback', warnings: [],
    createdAt: new Date().toISOString(), startedAt: new Date().toISOString(),
  };
  if (provider.id === 'videoretalk' && estSec > 600) {
    job.warnings.push(`VideoRetalk 实测约 10.5× 实时，预计 ${(estSec / 60).toFixed(0)} 分钟，超过 10 分钟验收；分段串行不改善`);
  }
  jobs.set(id, job);

  const tmp = mkdtempSync(join(tmpdir(), 'maicut-lipsync-'));
  try {
    let video: Buffer | null = null;
    if (provider.id !== 'fallback') {
      try {
        job.progress = 0.1;
        const task = await provider.create({ imageFile, audioFile, consentId });
        const deadline = Date.now() + timeoutMs;
        const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
        while (Date.now() < deadline) {
          if (jobs.get(id)?.status === 'canceled') throw new Error('已取消');
          const p = await provider.poll(task.taskId);
          if (p.status === 'done') {
            video = p.video;
            job.costUsd = Number(p.costUsd ?? estimateUsd);
            job.progress = 0.8;
            break;
          }
          if (p.status === 'failed') throw new Error(p.error || '供应商任务失败');
          job.progress = Math.max(job.progress, Math.min(0.7, 0.1 + Number(p.progress ?? 0) * 0.7));
          await sleep(deps.pollIntervalMs ?? 2000);
        }
        if (!video) throw new Error('供应商任务超时');
      } catch (e: any) {
        job.warnings.push(`供应商 ${provider.id} 不可用：${e?.message ?? e}；回退静态人像+音频`);
        job.fallback = true;
        job.progress = 0.2;
      }
    }

    if (jobs.get(id)?.status === 'canceled') throw new Error('已取消');
    const out = join(tmp, 'avatar.mp4');
    if (!video) {
      // 回退：静态人像/视频 + 音频
      (deps.generateFallback ?? generateStillFallback)(imageFile, audioFile, audioSec, out);
      if (!existsSync(out)) throw new Error('回退视频生成失败');
      job.costUsd = 0;
      job.progress = 0.6;
    } else {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(out, video);
    }

    const put = putAssetFromFile(out, 'avatar', 'mp4');
    const assetId = `av_${put.hash}`;
    job.assetId = assetId;
    job.assetSrc = put.src;
    job.progress = 0.75;

    if (input.ingest !== false) {
      if (jobs.get(id)?.status === 'canceled') throw new Error('已取消');
      const r = await (deps.ingest ?? ingestVideo)({
        file: out,
        filename: 'avatar.mp4',
        title: input.title ?? '数字人口播',
        preUploaded: { assetId, assetSrc: put.src, hash: put.hash, sizeBytes: put.sizeBytes },
        avatarId: input.avatarId,
        voiceId: input.voiceId,
        consentId,
        enhancedBy: job.fallback ? 'fallback' : provider.id,
      });
      job.docId = r.entry.id;
      job.progress = 1;
      job.status = 'done';
      job.doneAt = new Date().toISOString();
      return { job, entry: r };
    }

    job.progress = 1;
    job.status = 'done';
    job.doneAt = new Date().toISOString();
    return { job };
  } catch (e: any) {
    const canceled = jobs.get(id)?.status === 'canceled';
    if (!canceled) {
      job.status = 'failed';
      job.error = String(e?.message ?? e).slice(0, 400);
    }
    job.doneAt = new Date().toISOString();
    throw e;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** 异步创建（API 用）：立即返回 job，后台跑 */
export function createLipSyncJob(input: LipSyncInput, deps: LipSyncDeps = {}): LipSyncJob {
  const id = `ls_${++jobSeq}`;
  const placeholder: LipSyncJob = {
    id, status: 'queued', provider: String(input.provider ?? (isVideoRetalkConfigured() ? 'videoretalk' : 'fallback')), consentId: input.consentId,
    progress: 0, costUsd: 0, estimateUsd: 0, fallback: true, warnings: [], createdAt: new Date().toISOString(),
  };
  jobs.set(id, placeholder);
  void runLipSync(input, deps, { jobId: id })
    .catch((e) => {
      const j = jobs.get(id);
      if (j) {
        j.status = 'failed';
        j.error = String(e?.message ?? e).slice(0, 400);
        j.doneAt = new Date().toISOString();
      }
    });
  return jobs.get(id) ?? placeholder;
}
