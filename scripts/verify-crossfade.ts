#!/usr/bin/env tsx
/**
 * 交叉转场拼装的固定用例（2 镜 × 30 帧，转场 6 帧）
 *
 * 期望：可见段 24 + 混合 6 + 可见段 24 = 54 帧
 * 用法：tsx scripts/verify-crossfade.ts
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assembleWithTransitions, type ShotPlan } from '../src/render/assemble.js';

const ROOT = resolve(import.meta.dirname, '..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const FFPROBE = join(ROOT, 'bin/ffprobe');
const DIR = join(ROOT, 'build/fixture-crossfade');
const fps = 30;

rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });

const mk = (name: string, color: string) => {
  const f = join(DIR, `${name}.mp4`);
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=540x960:r=${fps}:d=1`, '-frames:v', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
  return f;
};

const a = mk('a', 'red@0.9');
const b = mk('b', 'blue@0.9');

const plan: ShotPlan[] = [
  { id: 's1', file: a, from: 0, duration: 30 },
  { id: 's2', file: b, from: 24, duration: 30, transitionIn: { type: 'fade', dur: 0.2 } },
];

const r = assembleWithTransitions(plan, join(DIR, 'out'), fps);
const frames = Number(execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'default=nw=1:nk=1', r.video], { encoding: 'utf8' }).trim());
const dur = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', r.video], { encoding: 'utf8' }).trim());

console.log(`segments=${r.segments.length} expected=${r.expectedFrames} actual=${frames} dur=${dur.toFixed(2)}s`);
if (frames !== 54 || Math.abs(dur - 1.8) > 0.1) {
  console.error('FAIL');
  process.exit(1);
}
console.log('PASS');
