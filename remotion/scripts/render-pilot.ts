import { ensureBundle } from './bundle-cache.js';
import { renderStill, selectComposition } from '@remotion/renderer';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const id = argv[0] ?? 'PilotSource';
const out = argv[1] ?? join(ROOT, 'build/pilot.png');
const { serveUrl } = await ensureBundle({
  entryPoint: join(ROOT, 'remotion/src/index.ts'),
  outDir: join(ROOT, 'remotion/.bundle'),
  publicDir: join(ROOT, 'remotion/public'),
});
const composition = await selectComposition({ serveUrl, id, inputProps: {} });
await renderStill({
  composition, serveUrl, frame: 30, output: resolve(out), inputProps: {},
  chromiumOptions: { gl: 'swangle' },
  browserExecutable: join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell'),
} as any);
console.log('pilot ->', out);
