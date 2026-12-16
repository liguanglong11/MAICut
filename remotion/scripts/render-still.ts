import { ensureBundle } from './bundle-cache.js';
import { renderStill, selectComposition } from '@remotion/renderer';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
import { chromeArg } from '../../src/render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const arg = (name: string, fallback?: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const docPath = arg('doc', argv[0])!;
const frame = Number(arg('frame', argv[1] ?? '160'));
const out = arg('out', argv[2] ?? join(ROOT, 'frames/still.png'))!;
const scale = Number(arg('scale', '1'));
const doc = JSON.parse(readFileSync(resolve(docPath), 'utf8'));

const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
process.once('exit', cleanupPublicDir);
syncAssetsToPublic(publicDir);
const { serveUrl, reused } = await ensureBundle({
  entryPoint: join(ROOT, 'remotion/src/index.ts'),
  outDir: join(ROOT, 'remotion/.bundle'),
  publicDir,
});
if (reused) console.log('bundle reused');
const composition = await selectComposition({ serveUrl, id: 'Film', inputProps: { doc } });
await renderStill({
  composition, serveUrl, frame, output: resolve(out), inputProps: { doc }, scale,
  chromiumOptions: { gl: 'swangle' },
  ...chromeArg(ROOT),
} as any);
console.log('still ->', out);
