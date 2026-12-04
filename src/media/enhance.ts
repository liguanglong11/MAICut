/**
 * P8 ingest 预处理：本地 ffmpeg，不依赖外部 API。
 * - 音频：highpass + afftdn 降噪 + loudnorm 响度归一（-16 LUFS）
 * - 视频：vidstab 两遍防抖
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type AudioEnhanceOptions = { denoise?: boolean; loudnorm?: boolean; targetLufs?: number };

export function audioEnhanceFilters(opts: AudioEnhanceOptions = {}): string[] {
  const f: string[] = ['highpass=f=70'];
  if (opts.denoise !== false) f.push('afftdn=nf=-25');
  if (opts.loudnorm !== false) f.push(`loudnorm=I=${opts.targetLufs ?? -16}:TP=-1.5:LRA=11`);
  return f;
}

/** 48k 单声道 wav 降噪/响度；返回输出路径 */
export function enhanceAudioFile(input: string, out: string, opts: AudioEnhanceOptions = {}): string {
  const filters = audioEnhanceFilters(opts);
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-i', input, '-vn', '-af', filters.join(','),
    '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 5 * 60 * 1000 });
  return out;
}

/** vidstab 两遍防抖；返回输出 mp4（无声） */
export function stabilizeVideo(input: string, out: string, opts: { shakiness?: number; smoothing?: number } = {}): string {
  const tmp = mkdtempSync(join(tmpdir(), 'maicut-vidstab-'));
  try {
    const trf = join(tmp, 'transforms.trf');
    execFileSync(FFMPEG, [
      '-y', '-v', 'error', '-i', input,
      '-vf', `vidstabdetect=shakiness=${opts.shakiness ?? 5}:accuracy=15:result=${trf}`,
      '-f', 'null', '-',
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
    execFileSync(FFMPEG, [
      '-y', '-v', 'error', '-i', input,
      '-vf', `vidstabtransform=input=${trf}:smoothing=${opts.smoothing ?? 10}:optzoom=1:zoomspeed=0.05`,
      '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
    return out;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
