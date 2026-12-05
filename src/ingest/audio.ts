/**
 * 录音导入：音频 → 波形可视化底片 → 复用口播视频管线（ASR/断句/字幕/原声）。
 * 这不是口型数字人；画面是音频波形，适合播客/口播录音先出片再精修。
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { ingestVideo, type IngestVideoResult } from './video.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');

export type IngestAudioInput = {
  file: string;
  filename?: string;
  title?: string;
  aspect?: '9:16' | '16:9';
  enhance?: { audio?: boolean; denoise?: boolean; gate?: boolean; deesser?: boolean; eq?: boolean };
};

export type IngestAudioDeps = { ingestVideo?: typeof ingestVideo };

/** 用 showwaves 把音频画成竖/横波形视频，再交给 ingestVideo 做 ASR。 */
export async function ingestAudio(input: IngestAudioInput, deps: IngestAudioDeps = {}): Promise<IngestVideoResult> {
  const tmp = mkdtempSync(join(tmpdir(), 'maicut-audio-'));
  const out = join(tmp, 'wave.mp4');
  const aspect = input.aspect === '16:9' ? '16:9' : '9:16';
  const W = aspect === '16:9' ? 1920 : 1080;
  const H = aspect === '16:9' ? 1080 : 1920;
  try {
    execFileSync(FFMPEG, [
      '-y', '-v', 'error', '-i', input.file,
      '-filter_complex', `[0:a]showwaves=s=${W}x${H}:mode=cline:rate=30:colors=0x3DFF7C,format=yuv420p[v]`,
      '-map', '[v]', '-map', '0:a',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out,
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 20 * 60 * 1000 });
    const title = String(input.title ?? '').trim() || basename(input.filename ?? input.file, extname(input.filename ?? input.file));
    return await (deps.ingestVideo ?? ingestVideo)({
      file: out,
      filename: `${title || 'audio'}.mp4`,
      title,
      aspect,
      enhance: input.enhance,
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
