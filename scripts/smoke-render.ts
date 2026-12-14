#!/usr/bin/env tsx
/**
 * 渲染体检（换机/改配置后跑一遍，报「秒/帧」）
 *
 *   tsx scripts/smoke-render.ts                    # 默认 540P / 4 镜 / 220 帧左右
 *   tsx scripts/smoke-render.ts --scale 1          # 1080P
 *   tsx scripts/smoke-render.ts --json             # 机器可读
 *
 * 为什么单独一个脚本：
 *   - `npx vitest run` 不碰真实渲染（Chromium + ffmpeg），换机后「测试全绿」不代表能出片；
 *   - 评测脚本 eval-video.ts 看画质，不看速度；
 *   - 固定文档 + 固定 540P，换机前后数字可以直接比（PROJECT.md P5 表就用它）。
 *
 * 只用卡片镜型：不依赖 B-roll / 配音 / 字体库，任何一台只装了 node+ffmpeg 的机器都能跑。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { planDocument } from '../src/plan/director.js';
import type { Sentence } from '../src/ingest/types.js';

const ROOT = resolve(import.meta.dirname, '..');
const TSX = join(ROOT, 'node_modules/.bin/tsx');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
const WORK = join(ROOT, 'build/smoke');

const arg = (name: string, def?: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};

const scale = Number(arg('scale', process.env.RENDER_SCALE ?? '0.5'));
const out = resolve(arg('out') ?? join(WORK, `smoke-${String(scale).replace('.', 'p')}.mp4`));
const json = process.argv.includes('--json');

const sent = (text: string, from: number, to: number): Sentence => ({ text, from, to, words: [{ w: text, from, to }] });
const sentences = [
  sent('你可能一直算错了成本。', 0, 2.2),
  sent('第一，先看成本结构。', 2.2, 4.2),
  sent('房租占了总成本的百分之六十。', 4.2, 7.4),
  sent('不是房租贵，而是选址错了。', 7.4, 10.0),
];

mkdirSync(WORK, { recursive: true });
const { doc } = planDocument(sentences, { fps: 30 });
const docPath = join(WORK, 'doc.json');
writeFileSync(docPath, JSON.stringify(doc, null, 2));

const frames = Math.max(...(doc.items as any[]).filter((i) => i.type === 'composite').map((i) => i.from + i.durationInFrames));
const shots = (doc.items as any[]).filter((i) => i.type === 'composite').length;

// 每次用干净缓存：要测的是「真渲染」，不是缓存命中
const cache = join(WORK, 'cache');
const rmCache = spawnSync('rm', ['-rf', cache]);

const t0 = Date.now();
const r = spawnSync(TSX, ['remotion/scripts/render-incremental.ts', '--doc', docPath, '--out', out, '--cache', cache, '--scale', String(scale)], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024,
});
const seconds = (Date.now() - t0) / 1000;
if (r.status !== 0) {
  process.stderr.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  throw new Error(`渲染失败（退出码 ${r.status}）`);
}

const probe = JSON.parse(
  execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration,size:stream=width,height', '-of', 'json', out], { encoding: 'utf8' }),
);
const duration = Number(probe.format?.duration ?? 0);
const sizeMB = +(Number(probe.format?.size ?? 0) / 1e6).toFixed(2);
const w = probe.streams?.[0]?.width;
const h = probe.streams?.[0]?.height;
const result = {
  platform: process.platform,
  arch: process.arch,
  scale,
  shots,
  frames,
  seconds: +seconds.toFixed(1),
  secPerFrame: +(seconds / frames).toFixed(3),
  out: { width: w, height: h, durationSec: +duration.toFixed(2), sizeMB },
};

if (json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`== 渲染体检 ${process.platform}/${process.arch} ==`);
  console.log(`镜头 ${shots}｜${frames} 帧｜${w}x${h}｜${result.seconds}s｜${result.secPerFrame}s/帧｜${sizeMB}MB`);
  console.log(`成片 ${out}`);
  if (seconds <= 0) throw new Error('计时异常');
}
