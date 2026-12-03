import { ensureBundle } from './bundle-cache.js';
import { renderStill, selectComposition } from '@remotion/renderer';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { syncAssetsToPublic } from '../../src/assets/store.js';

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

syncAssetsToPublic(join(ROOT, 'remotion/public'));
const { serveUrl, reused } = await ensureBundle({
  entryPoint: join(ROOT, 'remotion/src/index.ts'),
  outDir: join(ROOT, 'remotion/.bundle'),
  publicDir: join(ROOT, 'remotion/public'),
});
if (reused) console.log('bundle reused');
const composition = await selectComposition({ serveUrl, id: 'Film', inputProps: { doc } });
await renderStill({
  composition, serveUrl, frame, output: resolve(out), inputProps: { doc }, scale,
  chromiumOptions: { gl: 'swangle' },
  browserExecutable: join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell'),
} as any);
console.log('still ->', out);
