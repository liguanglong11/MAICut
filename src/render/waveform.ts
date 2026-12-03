/**
 * 时间轴波形（配音轨）
 *
 * 用 ffmpeg 解码成 8k 单声道 PCM，按时间映射到 buckets 峰值。
 * 只统计 audio item（t_voice / t_music / t_sfx 都会叠进来，UI 可只画想要的）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DocumentT } from '../schema/document.js';
import { dataRoot } from '../assets/store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const PUBLIC = join(ROOT, 'remotion/public');

function resolveAudio(src: string): string | null {
  const candidates = src.startsWith('assets/')
    ? [join(dataRoot(), src)]
    : [join(PUBLIC, src), join(dataRoot(), 'assets', src)];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

export function computeWaveform(doc: DocumentT, buckets = 480): number[] {
  const fps = doc.project.fps;
  const items = (doc.items as any[]).filter((i) => i.type === 'audio' && i.src);
  const end = (doc.items as any[]).reduce((a, i) => Math.max(a, i.from + i.durationInFrames), 0);
  const totalSec = Math.max(0.1, end / fps);
  const peaks = new Float32Array(buckets);

  for (const it of items) {
    const file = resolveAudio(String(it.src));
    if (!file) continue;
    let buf: Buffer;
    try {
      buf = execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 128 * 1024 * 1024 });
    } catch {
      continue;
    }
    const samples = new Int16Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 2));
    const startSec = it.from / fps;
    const durSec = it.durationInFrames / fps;
    const n = Math.min(samples.length, Math.max(1, Math.round(durSec * 8000)));
    for (let i = 0; i < n; i++) {
      const tAbs = startSec + i / 8000;
      const b = Math.min(buckets - 1, Math.max(0, Math.floor((tAbs / totalSec) * buckets)));
      const v = Math.abs(samples[i]) / 32768;
      if (v > peaks[b]) peaks[b] = v;
    }
  }

  return Array.from(peaks, (v) => +v.toFixed(3));
}
