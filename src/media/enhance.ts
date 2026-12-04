/**
 * P8 ingest / 资产增强：本地 ffmpeg，不依赖外部 API。
 * - 音频：highpass + afftdn + agate/deesser + loudnorm
 * - 视频：hqdn3d 降噪 / unsharp 锐化 / vidstab 两遍防抖
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type AudioEnhanceOptions = {
  denoise?: boolean; loudnorm?: boolean; targetLufs?: number;
  gate?: boolean; deesser?: boolean; eq?: boolean;
};

export function audioEnhanceFilters(opts: AudioEnhanceOptions = {}): string[] {
  const f: string[] = ['highpass=f=70'];
  if (opts.denoise !== false) f.push('afftdn=nf=-25');
  if (opts.gate) f.push('agate=threshold=0.02:ratio=2:attack=5:release=120');
  if (opts.deesser) f.push('deesser');
  if (opts.eq) f.push('equalizer=f=250:t=q:w=1:g=-2', 'equalizer=f=3500:t=q:w=1:g=2');
  if (opts.loudnorm !== false) f.push(`loudnorm=I=${opts.targetLufs ?? -16}:TP=-1.5:LRA=11`);
  return f;
}

export function enhanceAudioFile(input: string, out: string, opts: AudioEnhanceOptions = {}): string {
  const filters = audioEnhanceFilters(opts);
  execFileSync(FFMPEG, [
    '-y', '-v', 'error', '-i', input, '-vn', '-af', filters.join(','),
    '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 5 * 60 * 1000 });
  return out;
}

export type VideoEnhanceOptions = { stabilize?: boolean; denoise?: boolean; sharpen?: boolean; shakiness?: number; smoothing?: number };

export function videoEnhanceFilters(opts: VideoEnhanceOptions = {}): string[] {
  const f: string[] = [];
  if (opts.denoise) f.push('hqdn3d=4:3:6:4.5');
  if (opts.sharpen) f.push('unsharp=5:5:0.8:3:3:0.4');
  return f;
}

export function enhanceVideo(input: string, out: string, opts: VideoEnhanceOptions = {}): string {
  const filters = videoEnhanceFilters(opts);
  let tmp: string | null = null;
  try {
    let vf = filters.join(',');
    if (opts.stabilize) {
      tmp = mkdtempSync(join(tmpdir(), 'maicut-vidstab-'));
      const trf = join(tmp, 'transforms.trf');
      execFileSync(FFMPEG, [
        '-y', '-v', 'error', '-i', input,
        '-vf', `vidstabdetect=shakiness=${opts.shakiness ?? 5}:accuracy=15:result=${trf}`,
        '-f', 'null', '-',
      ], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
      vf = [`vidstabtransform=input=${trf}:smoothing=${opts.smoothing ?? 10}:optzoom=1:zoomspeed=0.05`, ...filters].filter(Boolean).join(',');
    }
    if (!vf) return input;
    execFileSync(FFMPEG, [
      '-y', '-v', 'error', '-i', input, '-vf', vf,
      '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
    return out;
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

/** 兼容旧调用 */
export function stabilizeVideo(input: string, out: string, opts: { shakiness?: number; smoothing?: number } = {}): string {
  return enhanceVideo(input, out, { stabilize: true, ...opts });
}

/** 噪声底（dB）：astats Overall；无法测量返回 null */
export function noiseFloorDb(file: string): number | null {
  try {
    const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-af', 'astats=metadata=1:reset=0', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const text = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
    const ms = [...text.matchAll(/Noise floor dB:\s*(-?[\d.]+)/g)];
    const v = ms.length ? Number(ms[ms.length - 1][1]) : NaN;
    return Number.isFinite(v) ? +v.toFixed(1) : null;
  } catch {
    return null;
  }
}

/** 视频 SSIM（原片 vs 增强）；无法测量返回 null */
export function videoSsim(a: string, b: string): number | null {
  try {
    const r = spawnSync(FFMPEG, ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const text = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
    const m = [...text.matchAll(/All:\s*([\d.]+)/g)];
    const v = m.length ? Number(m[m.length - 1][1]) : NaN;
    return Number.isFinite(v) ? +v.toFixed(4) : null;
  } catch {
    return null;
  }
}
