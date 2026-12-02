#!/usr/bin/env tsx
/**
 * 渲染一张 Clip 静帧，供帧回归使用。
 *
 * 用法：
 *   tsx scripts/render-clip-still.ts --out frames/x.png [--frame 30] [--text '...']
 *   tsx scripts/render-clip-still.ts --bundle-only
 *
 * 为什么单独一个脚本：
 *   bundle 一次要十几秒，帧回归要反复跑。bundle 结果缓存到 remotion/.bundle，命中即复用。
 */
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { existsSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { existsSync as exists } from 'node:fs';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE_DIR = join(ROOT, 'remotion/.bundle');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function getBundle(): Promise<string> {
  if (existsSync(join(BUNDLE_DIR, 'index.html'))) return BUNDLE_DIR;
  mkdirSync(dirname(BUNDLE_DIR), { recursive: true });
  const out = await bundle({ entryPoint: ENTRY, outDir: BUNDLE_DIR, publicDir: null as any });
  return out;
}

async function main() {
  const serveUrl = await getBundle();
  if (process.argv.includes('--bundle-only')) {
    console.log(`bundle ok -> ${serveUrl}`);
    return;
  }

  const out = arg('out');
  if (!out) throw new Error('缺少 --out');
  const frame = Number(arg('frame', '30'));
  const chrome =
    arg('chrome') ??
    process.env.CHROME_PATH ??
    join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell');
  const browserExecutable = exists(chrome) ? chrome : null;
  const text = arg('text', '这是第一张基线帧')!;

  const composition = await selectComposition({
    serveUrl,
    id: 'Clip',
    inputProps: { text },
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  await renderStill({
    composition,
    serveUrl,
    output: resolve(process.cwd(), out),
    frame,
    inputProps: { text },
    chromiumOptions: { gl: 'swangle' },
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  console.log(`still ok -> ${resolve(process.cwd(), out)} (frame ${frame})`);
}

main().catch((e) => {
  console.error('RENDER FAILED:', e?.stack ?? e);
  process.exit(1);
});
