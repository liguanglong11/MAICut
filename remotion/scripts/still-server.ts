/**
 * 常驻出帧服务：浏览器只开一次
 *
 * POST /render { docPath, frame, out, scale }
 * GET  /health → ok
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { ensureBundle } from './bundle-cache.js';
import { stageRenderPublicDir, syncAssetsToPublic } from '../../src/assets/store.js';
import { resolveChrome } from '../../src/render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');
const PORT = Number(process.env.STILL_PORT ?? 8910);
const browserExecutable = resolveChrome({ root: ROOT }).path;
const chromeOpt = browserExecutable ? { browserExecutable } : {};

const { dir: publicDir, cleanup: cleanupPublicDir } = stageRenderPublicDir(join(ROOT, 'remotion/public'));
process.once('exit', cleanupPublicDir);
syncAssetsToPublic(publicDir);
const { serveUrl, reused } = await ensureBundle({
  entryPoint: join(ROOT, 'remotion/src/index.ts'),
  outDir: join(ROOT, 'remotion/.bundle'),
  publicDir,
});
const browser = await openBrowser('chrome', { ...chromeOpt, chromiumOptions: { gl: 'swangle' } } as any);
console.log(`still-server ready on ${PORT}${reused ? ' (bundle reused)' : ''} chrome=${browserExecutable ?? 'auto'}`);

const server = createServer(async (req, res) => {
  if (req.url === '/health') {
    res.end('ok');
    return;
  }
  if (req.method !== 'POST' || req.url !== '/render') {
    res.statusCode = 404;
    res.end('not found');
    return;
  }
  let body = '';
  for await (const c of req) body += c;
  try {
    const { docPath, frame, out, scale } = JSON.parse(body);
    const doc = JSON.parse(readFileSync(resolve(docPath), 'utf8'));
    const composition = await selectComposition({
      serveUrl, id: 'Film', inputProps: { doc },
      puppeteerInstance: browser as any, ...chromeOpt,
    } as any);
    await renderStill({
      composition, serveUrl, frame, output: resolve(out), inputProps: { doc }, scale,
      chromiumOptions: { gl: 'swangle' }, puppeteerInstance: browser as any, ...chromeOpt,
    } as any);
    res.end(JSON.stringify({ ok: true }));
  } catch (e: any) {
    res.statusCode = 500;
    res.end(JSON.stringify({ ok: false, error: String(e?.message ?? e).slice(0, 300) }));
  }
});
server.listen(PORT, '127.0.0.1');
