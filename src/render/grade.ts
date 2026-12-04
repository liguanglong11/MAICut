/**
 * P7 Look 烘焙（导出用）
 *
 * 剪映/FCP7 的素材段不能带 CSS filter，所以按「源文件 + Look + 入点/时长」烘焙一个
 * 小片段（内容寻址缓存）；蒙版无法烘焙，导出时只警告。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dataRoot } from '../assets/store.js';
import type { LookT } from '../schema/document.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const CACHE = join(ROOT, 'build/cache/graded');

export function resolveLutPath(lut?: string): string | null {
  const s = String(lut ?? '').trim();
  if (!s) return null;
  const candidates = [
    s,
    join(dataRoot(), s),
    join(dataRoot(), 'assets', s),
    join(ROOT, 'remotion/public', s),
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

/** Look → ffmpeg 滤镜串（曝光用乘法 lutrgb，接近 CSS brightness(2^EV)） */
export function lookFilters(look: LookT, lutPath?: string | null): string {
  const parts: string[] = [];
  if (lutPath) parts.push(`lut3d='${lutPath.replace(/'/g, "\\'")}'`);
  const ev = Number(look.exposure ?? 0);
  if (Math.abs(ev) > 1e-6) {
    const f = (2 ** ev).toFixed(4);
    parts.push(`lutrgb=r='clip(val*${f},0,255)':g='clip(val*${f},0,255)':b='clip(val*${f},0,255)'`);
  }
  const c = Number(look.contrast ?? 1);
  const s = Number(look.saturation ?? 1);
  if (Math.abs(c - 1) > 1e-6 || Math.abs(s - 1) > 1e-6) {
    parts.push(`eq=contrast=${c.toFixed(3)}:saturation=${s.toFixed(3)}`);
  }
  return parts.join(',');
}

export type BakeOpts = { inSec: number; durSec: number; look: LookT };

/** 烘焙一段带 Look 的无声视频；同参数命中缓存。返回绝对路径 */
export function bakeLookClip(input: string, opts: BakeOpts): string {
  const st = statSync(input);
  const lutPath = resolveLutPath(opts.look.lut);
  if (opts.look.lut && !lutPath) throw new Error(`LUT 不存在：${opts.look.lut}`);
  const vf = lookFilters(opts.look, lutPath);
  if (!vf) throw new Error('Look 没有可烘焙的参数');
  const key = createHash('sha1')
    .update(JSON.stringify({ input, mtime: st.mtimeMs, size: st.size, look: opts.look, inSec: opts.inSec, durSec: opts.durSec }))
    .digest('hex')
    .slice(0, 20);
  mkdirSync(CACHE, { recursive: true });
  const out = join(CACHE, `${key}.mp4`);
  if (existsSync(out)) return out;
  execFileSync(FFMPEG, [
    '-y', '-v', 'error',
    '-ss', String(Math.max(0, opts.inSec)), '-t', String(Math.max(0.05, opts.durSec)),
    '-i', input, '-an', '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', out,
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60 * 1000 });
  return out;
}
