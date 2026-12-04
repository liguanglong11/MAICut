/**
 * P5 帧序列快路径：talking 镜渲染前把源视频抽成 30fps JPEG 序列。
 *
 * 背景：容器只有 ~1.5 核，Remotion OffthreadVideo 解码 1080P 视频约 2-3s/帧；
 * 同分辨率 <Img> 约 0.3s/帧。抽帧一次（几秒），换取整镜 5-10× 提速。
 * 仅处理 kind=talking、speed=1、非 loop；失败回退 OffthreadVideo。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type FrameSeq = { dir: string; count: number; extractedMs: number };

export function prepareTalkingFrames(opts: {
  srcFile: string; startSec: number; durSec: number; fps: number;
  width: number; height: number; publicDir: string; key: string;
}): FrameSeq | null {
  const { srcFile, startSec, durSec, fps, width, height, publicDir, key } = opts;
  if (!existsSync(srcFile) || durSec <= 0) return null;
  const rel = join('frames', key.replace(/[^a-zA-Z0-9_-]/g, '_'));
  const dir = join(publicDir, rel);
  const metaFile = join(dir, 'meta.json');
  const t0 = Date.now();
  if (existsSync(metaFile)) {
    try {
      const m = JSON.parse(readFileSync(metaFile, 'utf8'));
      if (m.count > 0 && existsSync(join(dir, 'f_0001.jpg'))) return { dir: rel, count: Number(m.count), extractedMs: 0 };
    } catch { /* 重建 */ }
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const vf = `fps=${fps},scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  try {
    execFileSync(FFMPEG, [
      '-y', '-v', 'error', '-ss', String(Math.max(0, startSec)), '-t', String(Math.max(1 / fps, durSec)), '-i', srcFile,
      '-vf', vf, '-q:v', '3', '-start_number', '1', join(dir, 'f_%04d.jpg'),
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 5 * 60 * 1000 });
    const files = readdirSync(dir).filter((f) => /^f_\d{4}\.jpg$/.test(f));
    if (!files.length) return null;
    const count = files.length;
    writeFileSync(metaFile, JSON.stringify({ count, src: srcFile, startSec, durSec, fps, width, height }));
    return { dir: rel, count, extractedMs: Date.now() - t0 };
  } catch {
    rmSync(dir, { recursive: true, force: true });
    return null;
  }
}

export function cleanupFrames(publicDir: string, dir: string): void {
  if (!dir || !dir.startsWith('frames/')) return;
  rmSync(join(publicDir, dir), { recursive: true, force: true });
}
