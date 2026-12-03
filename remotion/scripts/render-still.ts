import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { syncAssetsToPublic } from '../../src/assets/store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const docPath = process.argv[2];
const frame = Number(process.argv[3] ?? 160);
const out = process.argv[4] ?? join(ROOT, 'frames/still.png');
const doc = JSON.parse(readFileSync(resolve(docPath), 'utf8'));

syncAssetsToPublic(join(ROOT, 'remotion/public'));
const serveUrl = await bundle({ entryPoint: join(ROOT, 'remotion/src/index.ts'), outDir: join(ROOT, 'remotion/.bundle'), publicDir: join(ROOT, 'remotion/public') });
const composition = await selectComposition({ serveUrl, id: 'Film', inputProps: { doc } });
await renderStill({
  composition, serveUrl, frame, output: resolve(out), inputProps: { doc },
  chromiumOptions: { gl: 'swangle' },
  browserExecutable: join(ROOT, 'remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell'),
} as any);
console.log('still ->', out);
