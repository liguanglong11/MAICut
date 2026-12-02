/**
 * 响度归一（EBU R128，两遍）
 *
 * 为什么两遍：单遍动态模式对短音频补偿不稳（实测能差 2–3.6dB）。
 * 第一遍测量，第二遍 linear 精确归一到 -14 LUFS（短视频平台标准）。
 * 视频流直接 copy，不重编码。
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type LoudnormResult = {
  applied: boolean;
  inputLUFS: number | null;
  outputLUFS: number | null;
  targetLUFS: number;
  reason?: string;
};

const TARGET_I = -14;
const TARGET_TP = -1.5;

function run(args: string[]): string {
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
}

function parseMeasure(text: string): Record<string, string> | null {
  const blocks = [...text.matchAll(/\{[^{}]*"input_i"[^{}]*\}/g)];
  if (!blocks.length) return null;
  try {
    return JSON.parse(blocks[blocks.length - 1][0]);
  } catch {
    return null;
  }
}

export function loudnorm(input: string, output?: string, opts: { targetI?: number; targetTP?: number } = {}): LoudnormResult {
  const targetI = opts.targetI ?? TARGET_I;
  const targetTP = opts.targetTP ?? TARGET_TP;
  const out = output ?? input.replace(/\.mp4$/, '.norm.mp4');

  // 1) 测量
  const measureText = run([
    '-hide_banner', '-nostats', '-i', input,
    '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=11:print_format=json`,
    '-f', 'null', '-',
  ]);
  const m = parseMeasure(measureText);
  if (!m) return { applied: false, inputLUFS: null, outputLUFS: null, targetLUFS: targetI, reason: '测量失败（可能无音轨）' };

  // 2) 归一
  const af = [
    `loudnorm=I=${targetI}:TP=${targetTP}:LRA=11`,
    `measured_I=${m.input_i}`,
    `measured_TP=${m.input_tp}`,
    `measured_LRA=${m.input_lra}`,
    `measured_thresh=${m.input_thresh}`,
    `offset=${m.target_offset}`,
    'linear=true',
    'print_format=summary',
  ].join(':');

  const applyText = run([
    '-y', '-hide_banner', '-loglevel', 'error', '-i', input,
    '-af', af,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    out,
  ]);

  if (!existsSync(out)) {
    return { applied: false, inputLUFS: Number(m.input_i), outputLUFS: null, targetLUFS: targetI, reason: applyText.slice(-200) };
  }

  // 3) 复测
  const verify = parseMeasure(
    run(['-hide_banner', '-nostats', '-i', out, '-af', `loudnorm=I=${targetI}:TP=${targetTP}:print_format=json`, '-f', 'null', '-']),
  );

  return {
    applied: true,
    inputLUFS: Number(m.input_i),
    outputLUFS: verify ? Number(verify.input_i) : null,
    targetLUFS: targetI,
  };
}
