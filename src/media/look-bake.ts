/** Look 烘焙：把 CSS Look 的数值映射成 ffmpeg 滤镜，整片一次性套色。 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type LookLike = { lut?: string; exposure?: number; contrast?: number; saturation?: number };

export function lookFilter(look?: LookLike | null): string | null {
  if (!look) return null;
  const ev = Number(look.exposure ?? 0);
  const contrast = Number(look.contrast ?? 1);
  const saturation = Number(look.saturation ?? 1);
  const brightness = Math.max(-1, Math.min(1, 2 ** ev - 1));
  const parts: string[] = [];
  if (Math.abs(brightness) > 1e-4 || Math.abs(contrast - 1) > 1e-4 || Math.abs(saturation - 1) > 1e-4) {
    parts.push(`eq=brightness=${brightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`);
  }
  const tint: Record<string, string> = {
    cinematic: 'colorbalance=rs=0.04:gs=0.02:bs=-0.02',
    warm: 'colorbalance=rs=0.06:gs=0.02:bs=-0.03',
    cool: 'colorbalance=rs=-0.03:gs=0.00:bs=0.06',
    film: 'colorbalance=rs=0.03:gs=0.01:bs=-0.01',
  };
  if (look.lut && tint[look.lut]) parts.push(tint[look.lut]);
  return parts.length ? parts.join(',') : null;
}

export function bakeLook(input: string, output: string, look?: LookLike | null): boolean {
  const vf = lookFilter(look);
  if (!vf) return false;
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', input, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'copy', '-movflags', '+faststart', output], { timeout: 300_000 });
  return existsSync(output);
}
