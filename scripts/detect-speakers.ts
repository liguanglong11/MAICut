#!/usr/bin/env tsx
/**
 * 视觉说话人检测 CLI
 *
 * 用法：tsx scripts/detect-speakers.ts --clips a.mp4,b.mp4 --start 0 --dur 3
 * 输出每个机位的嘴部动作分，并给出推荐机位。
 */
import { resolve } from 'node:path';
import { initVision, mouthActivity, pickSpeaker } from '../src/media/vision.js';

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const clips = String(arg('clips', '')).split(',').filter(Boolean);
const start = Number(arg('start', '0'));
const dur = Number(arg('dur', '3'));
if (!clips.length) {
  console.error('用法：--clips a.mp4,b.mp4 [--start 0] [--dur 3]');
  process.exit(1);
}
await initVision();
const scores: any[] = [];
for (const c of clips) {
  const r = await mouthActivity(resolve(c), start, dur);
  scores.push({ id: c, ...r });
  console.log(`${c}  samples=${r.samples} detected=${r.detected} marMean=${r.marMean} activity=${r.activity}`);
}
console.log('recommend:', pickSpeaker(scores)?.id ?? '无法判断（检测不到人脸）');
