/** 源画幅 ≠ 项目画幅时的 cover 适配代理（导出剪映/FCP7 共用，缓存按源+画幅）。 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { probeMedia, type MediaInfo } from './draft.js';

const ROOT = resolve(import.meta.dirname, '../..');
const CACHE = join(ROOT, 'build/cache');
const FFMPEG = join(ROOT, 'bin/ffmpeg');

export function fitAspectProxy(file: string, W: number, H: number): { file: string; info: MediaInfo } | null {
  try {
    const st = statSync(file);
    const key = createHash('sha1').update(`${file}|${st.size}|${st.mtimeMs}|${W}x${H}`).digest('hex').slice(0, 16);
    const out = join(CACHE, `export-fit-${key}.mp4`);
    if (existsSync(out) && !probeMedia(out, W, H)) { try { rmSync(out, { force: true }); } catch { /* ignore */ } }
    if (!existsSync(out)) {
      mkdirSync(CACHE, { recursive: true });
      execFileSync(FFMPEG, [
        '-y', '-v', 'error', '-i', file,
        '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`,
        '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
      ], { maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
    }
    const fitted = probeMedia(out, W, H);
    return fitted ? { file: out, info: fitted } : null;
  } catch { return null; }
}
