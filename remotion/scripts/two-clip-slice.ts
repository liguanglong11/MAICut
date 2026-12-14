#!/usr/bin/env tsx
/**
 * 多镜垂直播片（P0-7）
 *
 * 验证：
 *   1. 分段渲染 + 拼装 ≈ 全片渲染（SSIM ≥ 0.999）
 *   2. 只改一镜 → 只重渲那一镜（增量比 ≈ 1/N）
 *   3. 拼装是否免费（流复制 vs 重编码）
 *
 * 用法：tsx scripts/two-clip-slice.ts [--clips 6]
 */
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { resolveChrome } from '../../src/render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE_DIR = join(ROOT, 'remotion/.bundle');
const OUT = join(ROOT, 'frames/slice');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const FPS = 30;
const CHROME = resolveChrome({ root: ROOT }).path;
const chromeOpt = CHROME ? { browserExecutable: CHROME } : {};

type ClipSpec = { title: string; sub?: string; durationInFrames: number };

const N = Number(process.argv[process.argv.indexOf('--clips') + 1]) || 6;
const FRAMES_PER_CLIP = 60; // 2s
const EDITED = Math.floor(N / 2); // 改中间那一镜

const clips = (): ClipSpec[] =>
  Array.from({ length: N }, (_, i) => ({
    title: `第 ${i + 1} 镜`,
    sub: `clip ${i + 1} of ${N}`,
    durationInFrames: FRAMES_PER_CLIP,
  }));

const editedClip = (): ClipSpec => ({
  title: `第 ${EDITED + 1} 镜（改过）`,
  sub: 'only this clip re-rendered',
  durationInFrames: FRAMES_PER_CLIP,
});

/** ClipSpec → composite item（与 Film 同一渲染路径） */
function toItem(c: ClipSpec, i: number) {
  const from = i * FRAMES_PER_CLIP;
  return {
    id: `i${i + 1}`,
    type: 'composite',
    track: 't_video',
    from,
    durationInFrames: c.durationInFrames,
    kind: 'bigword',
    params: { lines: [{ text: c.title }], sub: c.sub },
  };
}

function toDoc(list: ClipSpec[]) {
  return {
    version: '1.0',
    source: { type: 'script' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: FPS },
    tracks: [{ id: 't_video', type: 'video', z: 10 }],
    assets: {},
    items: list.map(toItem),
  };
}

const ms = (t: number) => `${(t / 1000).toFixed(2)}s`;

async function getBundle(): Promise<string> {
  // 每次重建：复用旧 bundle 会渲染出上一个版本的画面（已踩过）
  rmSync(BUNDLE_DIR, { recursive: true, force: true });
  return bundle({ entryPoint: ENTRY, outDir: BUNDLE_DIR, publicDir: null as any });
}

async function renderClip(serveUrl: string, browser: any, clip: ClipSpec, out: string, index = 0): Promise<number> {
  const t0 = Date.now();
  const inputProps = { item: toItem(clip, index) };
  const composition = await selectComposition({ serveUrl, id: 'ClipItem', inputProps, ...chromeOpt });
  await renderMedia({
    composition, serveUrl, codec: 'h264',
    pixelFormat: 'yuv420p', colorSpace: 'bt709',
    outputLocation: out, inputProps,
    ...chromeOpt, chromiumOptions: { gl: 'swangle' }, muted: true, puppeteerInstance: browser,
  });
  return Date.now() - t0;
}

async function renderFilm(serveUrl: string, browser: any, list: ClipSpec[], out: string): Promise<number> {
  const t0 = Date.now();
  const inputProps = { doc: toDoc(list) };
  const composition = await selectComposition({ serveUrl, id: 'Film', inputProps, ...chromeOpt });
  await renderMedia({
    composition, serveUrl, codec: 'h264',
    pixelFormat: 'yuv420p', colorSpace: 'bt709',
    outputLocation: out, inputProps,
    ...chromeOpt, chromiumOptions: { gl: 'swangle' }, muted: true, puppeteerInstance: browser,
  });
  return Date.now() - t0;
}

/** 流复制拼装；失败回退重编码 */
function concat(files: string[], out: string): { ms: number; mode: 'copy' | 'reencode' } {
  const list = join(OUT, 'list.txt');
  writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
  const t0 = Date.now();
  try {
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out]);
    return { ms: Date.now() - t0, mode: 'copy' };
  } catch {
    const t1 = Date.now();
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', out]);
    return { ms: Date.now() - t1, mode: 'reencode' };
  }
}

function ssim(a: string, b: string): number {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-'], { encoding: 'utf8' });
  const text = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  const m = text.match(/All:([0-9.]+)/);
  if (!m) throw new Error(`SSIM 解析失败（exit=${r.status}）：${text.slice(-300)}`);
  return Number(m[1]);
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const serveUrl = await getBundle();
  // 复用同一个浏览器：每次 renderMedia 新起 Chrome 要付 ~4-5s 固定开销（6 镜实测 7.1s/镜）
  const reuse = process.argv.includes('--reuse');
  const browser = reuse
    ? await openBrowser('chrome', { ...chromeOpt, chromiumOptions: { gl: 'swangle' } } as any)
    : undefined;
  const base = clips();

  // A：N 镜分段渲染 + 拼装
  const tA0 = Date.now();
  const files: string[] = [];
  const clipMs: number[] = [];
  for (let i = 0; i < base.length; i++) {
    const f = join(OUT, `clip${i + 1}.mp4`);
    clipMs.push(await renderClip(serveUrl, browser, base[i], f, i));
    files.push(f);
  }
  const asmA = concat(files, join(OUT, 'A.mp4'));
  const tA = Date.now() - tA0;

  // B：只改中间那一镜，只重渲它
  const tB0 = Date.now();
  const editedFile = join(OUT, `clip${EDITED + 1}.mp4`);
  const tEdit = await renderClip(serveUrl, browser, editedClip(), editedFile, EDITED);
  const asmB = concat(files, join(OUT, 'B.mp4'));
  const tB = Date.now() - tB0;

  // C：全片渲染
  const tC = await renderFilm(serveUrl, browser, base, join(OUT, 'C.mp4'));
  if (browser) await browser.close({ silent: true });

  const A = join(OUT, 'A.mp4'), B = join(OUT, 'B.mp4'), C = join(OUT, 'C.mp4');
  const ssimAB = ssim(A, B);
  const ssimAC = ssim(A, C);
  const totalFrames = N * FRAMES_PER_CLIP;

  const report = {
    at: new Date().toISOString(),
    clips: N,
    framesPerClip: FRAMES_PER_CLIP,
    totalFrames,
    edited: EDITED + 1,
    timings: {
      clipMs,
      clipAvgMs: Math.round(clipMs.reduce((a, b) => a + b, 0) / clipMs.length),
      assembleAMs: asmA.ms, assembleAMode: asmA.mode,
      sliceAMs: tA,
      editOneRenderMs: tEdit, editOneTotalMs: tB, assembleBMs: asmB.ms,
      fullFilmMs: tC,
    },
    ssim: { A_vs_B: ssimAB, A_vs_C: ssimAC },
    incrementalRatio: tB / tC,
    theoreticalRatio: 1 / N,
  };
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));

  console.log(`\n=== 多镜垂直播片（${N} 镜 × ${FRAMES_PER_CLIP} 帧 = ${totalFrames} 帧）===`);
  console.log(`分段渲染：${clipMs.map((x) => ms(x)).join(' / ')}　平均 ${ms(report.timings.clipAvgMs)}`);
  console.log(`拼装 A：${ms(asmA.ms)}（${asmA.mode}）　→ A 总 ${ms(tA)}`);
  console.log(`改第 ${EDITED + 1} 镜：渲 ${ms(tEdit)} + 拼装 ${ms(asmB.ms)}（${asmB.mode}）→ ${ms(tB)}`);
  console.log(`全片渲染：${ms(tC)}`);
  console.log(`SSIM(A,B) = ${ssimAB.toFixed(5)}　SSIM(A,C) = ${ssimAC.toFixed(5)}`);
  console.log(`增量比 = ${(report.incrementalRatio * 100).toFixed(1)}%（理论 1/${N} = ${(100 / N).toFixed(1)}%）`);

  const pass = ssimAC >= 0.999 && report.incrementalRatio <= 1 / 3;
  console.log(pass ? '\n✓ 门禁通过' : '\n✗ 门禁未过');
  process.exit(pass ? 0 : 1);
}

main().catch((e) => {
  console.error('SLICE FAILED:', e?.stack ?? e);
  process.exit(1);
});
