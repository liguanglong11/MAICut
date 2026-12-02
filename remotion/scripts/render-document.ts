#!/usr/bin/env tsx
/**
 * document → 整片 MP4（P1-4）
 *
 * 用法：
 *   npx tsx scripts/render-document.ts --doc /tmp/doc.plan.json --out frames/plan.mp4
 */
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { existsSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE = join(ROOT, 'remotion/.bundle');
const CHROME = join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const docPath = arg('doc');
  const out = arg('out');
  if (!docPath || !out) throw new Error('用法：--doc <json> --out <mp4>');
  const doc = JSON.parse(readFileSync(resolve(docPath), 'utf8'));

  rmSync(BUNDLE, { recursive: true, force: true });
  const serveUrl = await bundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir: null as any });

  const inputProps = { doc };
  const browserExecutable = existsSync(CHROME) ? CHROME : null;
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
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709',
    crf: 18,
    outputLocation: outAbs,
    inputProps,
    chromiumOptions: { gl: 'swangle' },
    muted: true,
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  console.log(`mp4 -> ${outAbs}（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
}

main().catch((e) => {
  console.error('RENDER DOC FAILED:', e?.stack ?? e);
  process.exit(1);
});
