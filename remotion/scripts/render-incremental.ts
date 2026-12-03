#!/usr/bin/env tsx
/**
 * P2 增量渲染：只渲改动镜头 + 拼装
 *
 * 用法：
 *   tsx scripts/render-incremental.ts --doc ../build/doc.bg.json --vo ../build/vo --out ../frames/inc.mp4
 *
 * 流程：
 *   1. 逐镜算指纹 → 缓存命中则复用 build/cache/<fp>.mp4
 *   2. 未命中的镜头用 ShotClip 单独渲染（局部时间，不含音频）
 *   3. concat 视频（流复制）
 *   4. 音频混音（anullsrc + adelay + amix）→ wav
 *   5. mux + 响度归一
 */
import { ensureBundle } from './bundle-cache.js';
import { openBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { shotFingerprint } from '../../src/render/fingerprint.js';
import { validateDocument } from '../../src/schema/document.js';
import { loudnorm } from '../../src/media/loudnorm.js';
import { syncAssetsToPublic } from '../../src/assets/store.js';
import { qcAssembly } from '../../src/render/qc.js';
import { relayoutByTransitions } from '../../src/timeline/overlap.js';
import { assembleWithTransitions } from '../../src/render/assemble.js';
import { planAudioMix } from '../../src/render/audio-mix.js';
import { stripCaptions } from '../../src/text/captions.js';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE = join(ROOT, 'remotion/.bundle');
const CHROME = join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell');
const FFMPEG = join(ROOT, 'bin/ffmpeg');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

type Stats = { shots: number; hits: number; renders: number; renderMs: number; concatMs: number; audioMs: number; muxMs: number };

async function main() {
  const docPath = arg('doc');
  const outPath = arg('out');
  if (!docPath || !outPath) throw new Error('用法：--doc <json> --vo <dir> --out <mp4>');
  // 统一规范化：CLI 传原始 JSON、API 传已校验的 doc，Zod 默认值必须一致，否则指纹对不上
  let rawDoc = validateDocument(JSON.parse(readFileSync(resolve(docPath), 'utf8')));
  let effectiveDocPath = resolve(docPath);
  if (process.argv.includes('--no-captions')) {
    rawDoc = stripCaptions(rawDoc);
    mkdirSync(join(ROOT, 'build'), { recursive: true });
    effectiveDocPath = join(ROOT, 'build', 'doc-nocap.json');
    writeFileSync(effectiveDocPath, JSON.stringify(rawDoc, null, 2));
  }
  const doc: any = relayoutByTransitions(rawDoc).doc;
  const fps = doc.project?.fps ?? 30;
  const width = doc.project?.width ?? 1080;
  const height = doc.project?.height ?? 1920;

  // 音频文件进 public
  const voDir = arg('vo');
  const publicDir = join(ROOT, 'remotion/public');
  if (voDir) {
    mkdirSync(join(publicDir, 'vo'), { recursive: true });
    cpSync(resolve(voDir), join(publicDir, 'vo'), {
      recursive: true,
      filter: (src) => !src.includes('.') || /\.(wav|mp3|m4a)$/.test(src),
    });
  }

  const cacheDir = resolve(arg('cache') ?? join(ROOT, 'build/cache'));
  mkdirSync(cacheDir, { recursive: true });

  const shots = (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  if (!shots.length) throw new Error('没有镜头');

  // 先看看命中了多少，全命中就不用起浏览器
  const plan = shots.map((s) => ({ shot: s, fp: shotFingerprint(doc, s.id), file: join(cacheDir, `${shotFingerprint(doc, s.id)}.mp4`) }));
  const missing = plan.filter((p) => !existsSync(p.file));

  const stats: Stats = { shots: shots.length, hits: plan.length - missing.length, renders: 0, renderMs: 0, concatMs: 0, audioMs: 0, muxMs: 0 };

  if (missing.length) {
    const copied = syncAssetsToPublic(publicDir);
    if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
    const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });
    const browserExecutable = existsSync(CHROME) ? CHROME : null;
    const reuseBrowser = process.argv.includes('--reuse');
    const browser = reuseBrowser
      ? await openBrowser('chrome', { ...(browserExecutable ? { browserExecutable } : {}), chromiumOptions: { gl: 'swangle' } } as any)
      : null;

    // 串行逐镜渲染。
    // 实测：本机 4 核、负载 3.0，并发 2 反而每镜从 ~20s 涨到 65–100s（GPU/CPU 争抢）；
    // 复用同一个浏览器也一样慢（内存压力）。所以保持「每镜独立浏览器 + 串行」。
    try {
    for (const p of missing) {
      const t0 = Date.now();
      const inputProps = { doc, shotId: p.shot.id };
      const composition = await selectComposition({ serveUrl, id: 'ShotClip', inputProps, ...(browser ? { puppeteerInstance: browser } : {}), ...(browserExecutable ? { browserExecutable } : {}) } as any);
      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        pixelFormat: 'yuv420p',
        colorSpace: 'bt709',
        crf: 18,
        outputLocation: p.file,
        inputProps,
        chromiumOptions: { gl: 'swangle' },
        muted: true,
        ...(browser ? { puppeteerInstance: browser } : {}),
        ...(browserExecutable ? { browserExecutable } : {}),
      } as any);
      stats.renders += 1;
      stats.renderMs += Date.now() - t0;
      console.log(`  render ${p.shot.id}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    }
    } finally {
      if (browser) await (browser as any).close();
    }
  }

  // 视频拼装：按转场裁切 + xfade 混合
  const tConcat = Date.now();
  const shotPlans = plan
    .map((p) => ({ id: p.shot.id, file: p.file, from: p.shot.from, duration: p.shot.durationInFrames, transitionIn: p.shot.transitionIn }))
    .sort((a, b) => a.from - b.from);
  const asm = assembleWithTransitions(shotPlans, join(cacheDir, 'seg'), fps);
  const videoPath = asm.video;
  stats.concatMs = Date.now() - tConcat;
  console.log(`assemble: ${asm.segments.length} 段 / ${asm.expectedFrames} 帧`);

  // 音频混音
  const totalSec = shots.reduce((a, s) => a + s.durationInFrames, 0) / fps;
  const audios = (doc.items as any[]).filter((i) => i.type === 'audio' && i.src);
  const mix = planAudioMix(
    audios.map((a) => ({ id: a.id, track: a.track, from: a.from, durationInFrames: a.durationInFrames, src: a.src, volume: a.volume })),
    fps,
  );
  const audioPath = join(cacheDir, 'mix.wav');
  const tAudio = Date.now();
  if (mix.length) {
    const inputs = ['-f', 'lavfi', '-t', String(totalSec), '-i', 'anullsrc=r=48000:cl=stereo'];
    const filters: string[] = [];
    const labels: string[] = ['[0:a]'];
    mix.forEach((m, i) => {
      inputs.push('-i', join(publicDir, m.src));
      const parts: string[] = [];
      if (m.fadeInSec > 0) parts.push(`afade=t=in:st=0:d=${m.fadeInSec.toFixed(3)}`);
      if (m.fadeOutSec > 0) parts.push(`afade=t=out:st=${Math.max(0, m.durSec - m.fadeOutSec).toFixed(3)}:d=${m.fadeOutSec.toFixed(3)}`);
      const ms = Math.round(m.startSec * 1000);
      parts.push(`adelay=${ms}|${ms}`);
      if (m.volume != null && m.volume !== 1) parts.push(`volume=${m.volume}`);
      filters.push(`[${i + 1}:a]${parts.join(',')}[a${i + 1}]`);
      labels.push(`[a${i + 1}]`);
    });
    const fc = `${filters.join(';')};${labels.join('')}amix=inputs=${labels.length}:normalize=0[aout]`;
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', fc, '-map', '[aout]', '-c:a', 'pcm_s16le', '-t', String(totalSec), audioPath]);
  }
  stats.audioMs = Date.now() - tAudio;

  // mux
  const tMux = Date.now();
  const outAbs = resolve(outPath);
  mkdirSync(dirname(outAbs), { recursive: true });
  if (audios.length && existsSync(audioPath)) {
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', videoPath, '-i', audioPath, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', outAbs]);
  } else {
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', videoPath, '-c', 'copy', outAbs]);
  }
  stats.muxMs = Date.now() - tMux;

  if (!process.argv.includes('--no-loudnorm')) {
    const nr = loudnorm(outAbs);
    if (nr.applied) {
      const norm = outAbs.replace(/\.mp4$/, '.norm.mp4');
      execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', norm, '-c', 'copy', outAbs]);
      rmSync(norm, { force: true });
      console.log(`loudnorm: ${nr.inputLUFS} → ${nr.outputLUFS} LUFS`);
    }
  }

  // 质检兜底：拼装不达标 → 退回全片渲染
  const qcShots: any[] = [];
  let acc = 0;
  const ordered = plan.map((p) => p.shot).sort((a: any, b: any) => a.from - b.from);
  ordered.forEach((shot: any, i: number) => {
    const p = plan.find((x) => x.shot.id === shot.id)!;
    const headTrim = i > 0 && shot.transitionIn ? Math.round(Number(shot.transitionIn.dur) * fps) : 0;
    const next = ordered[i + 1];
    const tailTrim = next?.transitionIn ? Math.round(Number(next.transitionIn.dur) * fps) : 0;
    if (i > 0 && shot.transitionIn) acc += Math.round(Number(shot.transitionIn.dur) * fps);
    const frames = shot.durationInFrames - headTrim - tailTrim;
    if (frames <= 0) return;
    qcShots.push({ id: shot.id, fromFrames: acc, frames, cacheFile: p.file, cacheOffset: headTrim, skipSsim: !!shot.transitionIn });
    acc += frames;
  });
  let qc: any;
  if (process.env.QC_FORCE_FAIL === '1') {
    qc = { pass: false, checks: [{ name: 'forced', pass: false, detail: 'QC_FORCE_FAIL=1（测试）' }] };
  } else {
    qc = qcAssembly({ video: outAbs, shots: qcShots, fps, expectAudio: audios.length > 0, expectedFrames: asm.expectedFrames, ssimThreshold: 0.995, skipSsim: shotPlans.every((s) => !s.transitionIn) });
  }
  for (const c of qc.checks) console.log(`QC ${c.pass ? 'pass' : 'FAIL'} ${c.name}: ${c.detail}`);
  if (!qc.pass) {
    console.log('QC fallback -> full render');
    const args = ['remotion/scripts/render-document.ts', '--doc', effectiveDocPath, '--out', outAbs];
    if (process.argv.includes('--no-captions')) args.push('--no-captions');
    if (voDir) args.push('--vo', resolve(voDir));
    execFileSync(join(ROOT, 'node_modules/.bin/tsx'), args, { cwd: ROOT, stdio: 'inherit' });
    console.log('QC fallback done');
  } else {
    console.log('QC pass');
  }

  console.log(`\n=== 增量渲染 ===`);
  console.log(`镜头 ${stats.shots}｜缓存命中 ${stats.hits}｜重渲 ${stats.renders}（${(stats.renderMs / 1000).toFixed(1)}s）`);
  console.log(`拼装 ${(stats.concatMs / 1000).toFixed(2)}s｜混音 ${(stats.audioMs / 1000).toFixed(2)}s｜mux ${(stats.muxMs / 1000).toFixed(2)}s`);
  console.log(`mp4 -> ${outAbs}`);
}

main().catch((e) => {
  console.error('INCREMENTAL FAILED:', e?.stack ?? e);
  process.exit(1);
});
