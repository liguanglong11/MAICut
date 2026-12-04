/**
 * 阿里云百炼 VideoRetalk provider（P10）
 *
 * 官方限制（华北2 北京）：
 *   - 视频 2s<时长<120s、≤300MB、边长 640–2048、15–60fps
 *   - 音频 2s<时长<120s、≤30MB
 *   - 输入必须是公网 HTTP(S) 或百炼临时存储 `oss://` URL
 *   - 异步：POST 提交 → GET /api/v1/tasks/{id} 轮询；video_url 24h 有效
 *
 * 本地文件先通过 `/api/v1/uploads` 拿凭证 → OSS 表单上传 → `oss://` URL，
 * 提交任务时带 `X-DashScope-OssResourceResolve: enable`。
 *
 * >120s：按 100s 切视频/音频，分别提交，全部完成后 ffmpeg concat（P10 分段）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { probeDuration } from '../export/draft.js';
import type { LipSyncProvider, ProviderPoll, ProviderTask } from './lipsync.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const BASE = 'https://dashscope.aliyuncs.com';
const MODEL = 'videoretalk';
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
const PRICE_PER_MIN = Number(process.env.LIPSYNC_VIDEORETALK_PRICE_PER_MIN ?? 0.68814);
const CHUNK_SEC = Math.max(20, Math.min(110, Number(process.env.LIPSYNC_VR_CHUNK_SEC ?? 100)));
const MAX_TOTAL_SEC = 600;

export function videoretalkApiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(join(ROOT, '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('未找到 DASHSCOPE_API_KEY');
  return k;
}

export function isVideoRetalkConfigured(): boolean {
  try { return !!videoretalkApiKey(); } catch { return false; }
}

/** 按秒切段；末段 <2s 时并入前段（仍 ≤120s） */
export function planVideoRetalkChunks(totalSec: number, chunkSec = CHUNK_SEC): Array<{ start: number; end: number }> {
  const total = Math.max(0, totalSec);
  const out: Array<{ start: number; end: number }> = [];
  for (let s = 0; s < total - 1e-6; s += chunkSec) out.push({ start: +s.toFixed(3), end: +Math.min(total, s + chunkSec).toFixed(3) });
  while (out.length > 1 && out[out.length - 1].end - out[out.length - 1].start < 2) {
    const last = out.pop()!;
    out[out.length - 1].end = last.end;
  }
  return out;
}

type Policy = {
  policy: string; signature: string; upload_dir: string; upload_host: string;
  oss_access_key_id: string; x_oss_object_acl: string; x_oss_forbid_overwrite: string;
};

async function getPolicy(model = MODEL): Promise<Policy> {
  const u = new URL(`${BASE}/api/v1/uploads`);
  u.searchParams.set('action', 'getPolicy');
  u.searchParams.set('model', model);
  const r = await fetch(u, {
    headers: { Authorization: `Bearer ${videoretalkApiKey()}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`获取上传凭证失败 ${r.status}：${j?.message ?? j?.code ?? ''}`);
  return j.data as Policy;
}

/** 上传本地文件到百炼临时存储，返回 oss:// URL（48h） */
export async function uploadTempFile(file: string, model = MODEL): Promise<string> {
  const size = statSync(file).size;
  const isVideo = ['.mp4', '.mov', '.avi'].includes(extname(file).toLowerCase());
  if (isVideo && size > 300 * 1024 * 1024) throw new Error('视频超过 VideoRetalk 300MB 限制');
  if (!isVideo && size > 30 * 1024 * 1024) throw new Error('音频超过 VideoRetalk 30MB 限制');

  const policy = await getPolicy(model);
  const key = `${policy.upload_dir}/${basename(file)}`;
  const fd = new FormData();
  fd.append('OSSAccessKeyId', policy.oss_access_key_id);
  fd.append('policy', policy.policy);
  fd.append('Signature', policy.signature);
  fd.append('key', key);
  fd.append('x-oss-object-acl', policy.x_oss_object_acl);
  fd.append('x-oss-forbid-overwrite', policy.x_oss_forbid_overwrite);
  fd.append('success_action_status', '200');
  fd.append('file', new Blob([readFileSync(file)]), basename(file));
  const r = await fetch(policy.upload_host, { method: 'POST', body: fd, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`上传临时文件失败 ${r.status}：${(await r.text()).slice(0, 200)}`);
  return `oss://${key}`;
}

/** 图片 → 静态人像视频（输出 1080×1920；时长跟音频） */
export function imageToTalkingBase(imageFile: string, audioSec: number, out: string): string {
  const dur = Math.max(2.1, Math.min(MAX_TOTAL_SEC, audioSec || 3));
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-loop', '1', '-i', imageFile,
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black',
    '-t', String(dur), '-r', '30', '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  return out;
}

/** 视频 → 覆盖整段音频时长的无声基准视频（短则循环，长则裁剪） */
function prepareBaseVideo(input: string, audioSec: number, out: string): string {
  const isImage = IMAGE_EXT.has(extname(input).toLowerCase());
  if (isImage) return imageToTalkingBase(input, audioSec, out);
  const dur = probeDuration(input) ?? 0;
  if (dur <= 0) throw new Error('读不到视频时长');
  // 视频已覆盖整段音频时直接作为基准，避免整片二次编码（分段时再精确裁切）
  if (dur + 0.05 >= audioSec && dur < 120 * 10) return input;
  const args = dur + 0.05 >= audioSec
    ? ['-y', '-v', 'error', '-i', input]
    : ['-y', '-v', 'error', '-stream_loop', '-1', '-i', input];
  execFileSync(FFMPEG, [
    ...args, '-t', String(Math.min(MAX_TOTAL_SEC, audioSec)), '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out,
  ], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  return out;
}

function splitVideo(file: string, start: number, dur: number, out: string): string {
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-ss', String(start), '-t', String(dur), '-i', file, '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', out,
  ], { maxBuffer: 64 * 1024 * 1024, timeout: 5 * 60 * 1000 });
  return out;
}

function splitAudio(file: string, start: number, dur: number, out: string): string {
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 5 * 60 * 1000 });
  return out;
}

async function submit(videoUrl: string, audioUrl: string): Promise<string> {
  const r = await fetch(`${BASE}/api/v1/services/aigc/image2video/video-synthesis`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${videoretalkApiKey()}`,
      'Content-Type': 'application/json',
      'X-DashScope-Async': 'enable',
      'X-DashScope-OssResourceResolve': 'enable',
    },
    body: JSON.stringify({
      model: MODEL,
      input: { video_url: videoUrl, audio_url: audioUrl },
      parameters: { video_extension: true },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j?.output?.task_id) throw new Error(`VideoRetalk 提交失败 ${r.status}：${j?.message ?? j?.code ?? ''}`);
  return String(j.output.task_id);
}

async function pollSingle(taskId: string): Promise<ProviderPoll> {
  const r = await fetch(`${BASE}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${videoretalkApiKey()}` },
    signal: AbortSignal.timeout(60_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return { status: 'failed', error: `查询失败 ${r.status}：${j?.message ?? j?.code ?? ''}` };
  const st = String(j?.output?.task_status ?? 'UNKNOWN');
  if (st === 'SUCCEEDED') {
    const url = String(j?.output?.video_url ?? '');
    if (!url) return { status: 'failed', error: '成功但无 video_url' };
    const vr = await fetch(url, { signal: AbortSignal.timeout(300_000) });
    if (!vr.ok) return { status: 'failed', error: `下载结果失败 ${vr.status}` };
    const buf = Buffer.from(await vr.arrayBuffer());
    const usedSec = Number(j?.usage?.video_duration ?? 0);
    const costUsd = usedSec > 0 ? +(PRICE_PER_MIN * (usedSec / 60)).toFixed(4) : undefined;
    return { status: 'done', video: buf, ...(costUsd != null ? { costUsd } : {}) };
  }
  if (st === 'FAILED' || st === 'UNKNOWN') {
    return { status: 'failed', error: `${j?.output?.code ?? st}：${j?.output?.message ?? '任务失败'}` };
  }
  const progress = st === 'RUNNING' ? 0.5 : st === 'POST-PROCESSING' ? 0.85 : 0.2;
  return { status: 'processing', progress };
}

type Multi = { tasks: string[]; videos: Array<Buffer | null>; costs: number[] };

/** 多个任务完成后按顺序拼接（优先流复制，失败重编码） */
function concatVideos(videos: Buffer[]): Buffer {
  const tmp = mkdtempSync(join(tmpdir(), 'maicut-vr-concat-'));
  try {
    const list: string[] = [];
    videos.forEach((buf, i) => {
      const f = join(tmp, `part_${String(i).padStart(3, '0')}.mp4`);
      writeFileSync(f, buf);
      list.push(`file '${f.replace(/'/g, "'\\''")}'`);
    });
    const listFile = join(tmp, 'list.txt');
    writeFileSync(listFile, list.join('\n'));
    const out = join(tmp, 'out.mp4');
    try {
      execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', out], { maxBuffer: 64 * 1024 * 1024 });
    } catch {
      execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', out], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
    }
    return readFileSync(out);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const multiJobs = new Map<string, Multi>();

export const videoretalkProvider: LipSyncProvider = {
  id: 'videoretalk',
  label: '阿里云百炼 VideoRetalk',
  pricePerMinUsd: PRICE_PER_MIN,

  async create({ imageFile, audioFile }): Promise<ProviderTask> {
    const audioSec = probeDuration(audioFile) ?? 0;
    if (!(audioSec > 2)) throw new Error(`VideoRetalk 音频需 >2s（当前 ${audioSec.toFixed(1)}s）`);
    if (audioSec > MAX_TOTAL_SEC) throw new Error(`时长超过 ${MAX_TOTAL_SEC}s 上限`);
    const tmp = mkdtempSync(join(tmpdir(), 'maicut-vr-'));
    try {
      // 统一生成与音频等长的无声基准视频（短视频循环、图片转静态、长视频裁剪）
      const base = prepareBaseVideo(imageFile, audioSec, join(tmp, 'base.mp4'));
      const chunks = audioSec > CHUNK_SEC ? planVideoRetalkChunks(audioSec) : [{ start: 0, end: audioSec }];
      const tasks: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i];
        const dur = +(c.end - c.start).toFixed(3);
        const vf = splitVideo(base, c.start, dur, join(tmp, `v_${i}.mp4`));
        const af = splitAudio(audioFile, c.start, dur, join(tmp, `a_${i}.wav`));
        const [vu, au] = await Promise.all([uploadTempFile(vf), uploadTempFile(af)]);
        tasks.push(await submit(vu, au));
      }
      if (tasks.length === 1) return { taskId: tasks[0] };
      const id = `multi:${randomUUID()}`;
      multiJobs.set(id, { tasks, videos: tasks.map(() => null), costs: tasks.map(() => 0) });
      return { taskId: id };
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  },

  async poll(taskId: string): Promise<ProviderPoll> {
    if (!taskId.startsWith('multi:')) return pollSingle(taskId);
    const st = multiJobs.get(taskId);
    if (!st) return { status: 'failed', error: '分段任务状态丢失' };
    let done = 0;
    for (let i = 0; i < st.tasks.length; i++) {
      if (st.videos[i]) { done += 1; continue; }
      const p = await pollSingle(st.tasks[i]);
      if (p.status === 'failed') return { status: 'failed', error: `第 ${i + 1} 段失败：${p.error}` };
      if (p.status === 'done') {
        st.videos[i] = p.video;
        st.costs[i] = Number(p.costUsd ?? 0);
        done += 1;
      }
    }
    if (done < st.tasks.length) {
      return { status: 'processing', progress: 0.15 + 0.75 * (done / st.tasks.length) };
    }
    const video = concatVideos(st.videos as Buffer[]);
    const cost = +st.costs.reduce((a, b) => a + b, 0).toFixed(4);
    multiJobs.delete(taskId);
    return { status: 'done', video, ...(cost > 0 ? { costUsd: cost } : {}) };
  },
};
