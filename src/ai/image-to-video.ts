/**
 * 万相图生视频（P10 图片人像 → 动态底片）
 *
 * 流程：本地图片上传百炼临时 OSS → wan2.2-i2v-flash 异步任务 → 轮询 → 下载 5s 底片。
 * 底片只做“轻微点头/眨眼/呼吸”，之后交给 VideoRetalk 逐镜变口型。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { videoretalkApiKey, uploadTempFile } from './videoretalk.js';

const ROOT = resolve(import.meta.dirname, '../..');
const BASE = 'https://dashscope.aliyuncs.com';
const MODEL = process.env.WAN_I2V_MODEL ?? 'wan2.6-i2v-flash';
const RESOLUTION = process.env.WAN_I2V_RESOLUTION ?? '720P';
const PRICE_PER_SEC = Number(process.env.WAN_I2V_PRICE_PER_SEC ?? 0.036);
const CACHE = join(ROOT, 'build/cache/i2v');
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);

const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export const DEFAULT_MOTION_PROMPT = '保持人物长相、服装、背景和镜头不变，人物正面近景，自然眨眼、轻微点头、呼吸和细微表情变化，像在说话前自然准备；不要大幅转头、不要走动、不要改变构图，画面稳定，真实质感。';

export type MotionResult = { file: string; buffer: Buffer; model: string; durationSec: number; costUsd: number; cached: boolean };

/** 本地图片 → 动态底片（缓存；5s） */
export async function imageToMotion(imageFile: string, opts: { prompt?: string; durationSec?: number } = {}): Promise<MotionResult> {
  if (!existsSync(imageFile)) throw new Error(`图片不存在：${imageFile}`);
  if (!IMAGE_EXT.has(extname(imageFile).toLowerCase())) throw new Error('图生视频仅支持 jpg/png/webp/bmp');
  const size = statSync(imageFile).size;
  if (size > 10 * 1024 * 1024) throw new Error('图片超过万相 10MB 限制');
  const durationSec = MODEL.startsWith('wan2.2') ? 5 : Math.max(2, Math.min(15, opts.durationSec ?? 5));
  const maxCost = Number(process.env.WAN_I2V_MAX_COST_USD ?? 0.5);
  const estimate = +(PRICE_PER_SEC * durationSec).toFixed(4);
  if (Number.isFinite(maxCost) && estimate > maxCost) throw new Error(`图生视频预估 $${estimate} 超过上限 $${maxCost}`);
  const prompt = opts.prompt ?? DEFAULT_MOTION_PROMPT;
  const key = createHash('sha1').update(JSON.stringify({ model: MODEL, resolution: RESOLUTION, prompt, durationSec, audio: false, file: `${imageFile}|${size}|${statSync(imageFile).mtimeMs}` })).digest('hex').slice(0, 20);
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `${key}.mp4`);
  if (existsSync(cacheFile)) return { file: cacheFile, buffer: readFileSync(cacheFile), model: MODEL, durationSec, costUsd: 0, cached: true };

  const imgUrl = await uploadTempFile(imageFile, MODEL);
  const sub = await fetch(`${BASE}/api/v1/services/aigc/video-generation/video-synthesis`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${videoretalkApiKey()}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable',
      'X-DashScope-OssResourceResolve': 'enable',
    },
    body: JSON.stringify({
      model: MODEL,
      input: { prompt, negative_prompt: '变形, 换脸, 多人, 大幅移动, 镜头切换, 模糊, 低质量', img_url: imgUrl },
      parameters: { resolution: RESOLUTION, duration: durationSec, prompt_extend: false, watermark: false, ...(MODEL.startsWith('wan2.6') ? { audio: false } : {}) },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const sj: any = await sub.json().catch(() => ({}));
  const taskId = sj?.output?.task_id;
  if (!sub.ok || !taskId) throw new Error(`图生视频提交失败 ${sub.status}：${sj?.message ?? sj?.code ?? ''}`);

  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    const q = await fetch(`${BASE}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
      headers: { Authorization: `Bearer ${videoretalkApiKey()}` },
      signal: AbortSignal.timeout(60_000),
    });
    const qj: any = await q.json().catch(() => ({}));
    const st = String(qj?.output?.task_status ?? 'UNKNOWN');
    if (st === 'SUCCEEDED') {
      const url = String(qj?.output?.video_url ?? '');
      if (!url) throw new Error('图生视频成功但无 video_url');
      const vr = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!vr.ok) throw new Error(`图生视频下载失败 ${vr.status}`);
      const buffer = Buffer.from(await vr.arrayBuffer());
      writeFileSync(cacheFile, buffer);
      const used = Number(qj?.usage?.duration ?? durationSec);
      return { file: cacheFile, buffer, model: MODEL, durationSec: used, costUsd: +(PRICE_PER_SEC * used).toFixed(4), cached: false };
    }
    if (st === 'FAILED' || st === 'UNKNOWN') throw new Error(`图生视频失败：${qj?.output?.message ?? qj?.output?.code ?? st}`);
  }
  throw new Error('图生视频超时（10 分钟）');
}

/** 回退：图片 → 5s 静态人像底片（无动态，但可继续 VideoRetalk 变口型） */
export function imageToStaticVideo(imageFile: string, out: string, durationSec = 5, width = 720, height = 1280): string {
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-loop', '1', '-i', imageFile,
    '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    '-t', String(durationSec), '-r', '30', '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 120_000 });
  return out;
}
