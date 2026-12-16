#!/usr/bin/env tsx
/**
 * document → 整片 MP4（P1-4）
 *
 * 用法：
 *   npx tsx scripts/render-document.ts --doc /tmp/doc.plan.json --out frames/plan.mp4
 */
import { ensureBundle } from './bundle-cache.js';
import { stripCaptions } from '../../src/text/captions.js';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { existsSync, readFileSync, rmSync, mkdirSync, cpSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loudnorm } from '../../src/media/loudnorm.js';
import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
import { chromeSummary, resolveChrome } from '../../src/render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE = join(ROOT, 'remotion/.bundle');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const docPath = arg('doc');
  const out = arg('out');
  if (!docPath || !out) throw new Error('用法：--doc <json> --out <mp4>');
  const docRaw = JSON.parse(readFileSync(resolve(docPath), 'utf8'));
  const scaleArg = Number(arg('scale') ?? process.env.RENDER_SCALE ?? 1);
  const scale = Math.min(1, Math.max(0.25, Number.isFinite(scaleArg) ? scaleArg : 1));
const doc = process.argv.includes('--no-captions') ? stripCaptions(docRaw) : docRaw;

  // 配音文件：--vo <dir> 里的 wav 拷进 remotion/public/vo/（staticFile 只认 public 目录）
  const voDir = arg('vo');
  const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  process.once('exit', cleanupPublicDir);
  if (voDir) {
    mkdirSync(join(publicDir, 'vo'), { recursive: true });
    cpSync(resolve(voDir), join(publicDir, 'vo'), {
      recursive: true,
      filter: (src) => src.endsWith('.wav') || src.endsWith('.mp3') || src.endsWith('.m4a') || !src.includes('.'),
    });
    console.log(`vo -> ${join(publicDir, 'vo')}`);
  }

  rmSync(BUNDLE, { recursive: true, force: true });
  const copied = syncAssetsToPublic(publicDir);
  if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
  const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });

  const inputProps = { doc };
  const browserExecutable = resolveChrome({ root: ROOT }).path;
  console.log(`chrome: ${chromeSummary(ROOT)}`);
  const composition = await selectComposition({
    serveUrl,
    id: 'Film',
    inputProps,
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  console.log(`composition: ${composition.width}x${composition.height} @${composition.fps}fps ${composition.durationInFrames} 帧`);
  const t0 = Date.now();
  const outAbs = resolve(out);
  mkdirSync(dirname(outAbs), { recursive: true });

  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    timeoutInMilliseconds: 300000,
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709',
    crf: 18,
    scale,
    outputLocation: outAbs,
    inputProps,
    chromiumOptions: { gl: 'swangle' },
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  // 响度归一（-14 LUFS）；--no-loudnorm 可跳过
  if (!process.argv.includes('--no-loudnorm')) {
    const nr = loudnorm(outAbs);
    if (nr.applied) {
      const norm = outAbs.replace(/\.mp4$/, '.norm.mp4');
      renameSync(norm, outAbs);
      console.log(`loudnorm: ${nr.inputLUFS} → ${nr.outputLUFS} LUFS`);
    } else {
      console.warn(`loudnorm 未应用：${nr.reason ?? 'unknown'}`);
    }
  }

  console.log(`mp4 -> ${outAbs}（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
}

main().catch((e) => {
  console.error('RENDER DOC FAILED:', e?.stack ?? e);
  process.exit(1);
});
