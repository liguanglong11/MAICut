#!/usr/bin/env tsx
/**
 * document → 分段渲染 → concat（长片防单次 300s 页面超时）
 * 用法：tsx scripts/render-segmented.ts --doc x.json --out x.mp4 --scale .5 [--segment-frames 900]
 */
import { ensureBundle } from './bundle-cache.js';
import { stripCaptions } from '../../src/text/captions.js';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, renameSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loudnorm } from '../../src/media/loudnorm.js';
import { bakeLook } from '../../src/media/look-bake.js';
import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
import { resolveChrome } from '../../src/render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');
const ENTRY = join(ROOT, 'remotion/src/index.ts');
const BUNDLE = join(ROOT, 'remotion/.bundle');
const CHROME = resolveChrome({ root: ROOT }).path;
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
function arg(n: string, d?: string) { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; }

async function main() {
  const docPath = arg('doc'); const out = arg('out');
  if (!docPath || !out) throw new Error('用法：--doc <json> --out <mp4>');
  const docRaw = JSON.parse(readFileSync(resolve(docPath), 'utf8'));
  const bake = process.argv.includes('--bake-look');
  const look = bake ? docRaw?.project?.look : null;
  if (bake && docRaw?.project?.look) delete docRaw.project.look;
  const doc = process.argv.includes('--no-captions') ? stripCaptions(docRaw) : docRaw;
  const scaleArg = Number(arg('scale') ?? process.env.RENDER_SCALE ?? 1);
  const scale = Math.min(1, Math.max(0.25, Number.isFinite(scaleArg) ? scaleArg : 1));
  const segFrames = Math.max(1, Number(arg('segment-frames') ?? 900));
  const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
  process.once('exit', cleanupPublicDir);
  rmSync(BUNDLE, { recursive: true, force: true });
  const copied = syncAssetsToPublic(publicDir);
  if (copied) console.log(`assets: ${copied} 个文件同步到 public`);
  const { serveUrl } = await ensureBundle({ entryPoint: ENTRY, outDir: BUNDLE, publicDir });
  const inputProps = { doc };
  const browserExecutable = CHROME;
  const composition = await selectComposition({ serveUrl, id: 'Film', inputProps, ...(browserExecutable ? { browserExecutable } : {}) });
  const total = composition.durationInFrames;
  console.log(`composition: ${composition.width}x${composition.height} @${composition.fps}fps ${total} 帧；segment=${segFrames}`);
  const outAbs = resolve(out); mkdirSync(dirname(outAbs), { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), 'seg-render-'));
  const files: string[] = [];
  try {
    for (let start = 0, i = 0; start < total; start += segFrames, i++) {
      const end = Math.min(total - 1, start + segFrames - 1);
      const f = join(dir, `seg-${String(i).padStart(3, '0')}.mp4`);
      console.log(`segment ${i + 1}: frames ${start}-${end}`);
      await renderMedia({ composition, serveUrl, codec: 'h264', timeoutInMilliseconds: 300000, pixelFormat: 'yuv420p', colorSpace: 'bt709', crf: 18, scale, outputLocation: f, inputProps, frameRange: [start, end], chromiumOptions: { gl: 'swangle' }, ...(browserExecutable ? { browserExecutable } : {}) } as any);
      files.push(f);
    }
    const list = join(dir, 'concat.txt');
    writeFileSync(list, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', outAbs], { timeout: 300_000 });
    if (bake && look) {
      const baked = join(dir, 'baked.mp4');
      if (bakeLook(outAbs, baked, look)) { copyFileSync(baked, outAbs); console.log('look baked'); }
    }
    if (!process.argv.includes('--no-loudnorm')) {
      const nr = loudnorm(outAbs);
      if (nr.applied) { renameSync(outAbs.replace(/\.mp4$/, '.norm.mp4'), outAbs); console.log(`loudnorm: ${nr.inputLUFS} → ${nr.outputLUFS} LUFS`); }
    }
    console.log(`segmented mp4 -> ${outAbs}（${files.length} 段）`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error('SEGMENTED RENDER FAILED:', e?.stack ?? e); process.exit(1); });
