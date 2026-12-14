/**
 * 静态托管我们自己的编辑器页面（web/）
 *
 * 只白名单几个路径，避免目录穿越；API 仍走 /api/*。
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { extname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const WEB = resolve(import.meta.dirname, '../../web');
const STILLS = resolve(import.meta.dirname, '../../remotion/public/still');
const assetsRoot = () => resolve(process.env.MAICUT_DATA ?? resolve(import.meta.dirname, '../..', 'data'), 'assets');

/**
 * 真正的目录包含判断。
 * 旧写法 `file.startsWith(base)` 会被「同前缀兄弟目录」骗过：
 * base=…/data/assets 时，…/data/assets_evil/x 也 startsWith(base)。
 * 配合 `%2f` 编码的 `..`（WHATWG URL 不会把 `..%2f` 当 dot-segment 归一化），
 * 请求 `/assets/..%2fassets_evil/secret.txt` 就能读到素材目录之外的文件。
 */
export function isInside(base: string, file: string): boolean {
  const rel = relative(resolve(base), resolve(file));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

export const WEB_FILES = ['/editor.html', '/editor-v49.html', '/editor-v49.css', '/editor-v49.js', '/v49-pages.css', '/app.css', '/app.js', '/works.html', '/jobs.html', '/materials.html', '/new.html', '/home.html', '/batch.html', '/batch-jobs.html', '/settings.html', '/lipsync.html', '/mix.html', '/library.html', '/render.html', '/done.html', '/ui.js', '/MAIBuild.html', '/MAIBuild-vena.html', '/MAIBuild-yanping.html', '/MAIBuild-martins.html', '/maibuild-index.html', '/maibuild-manifest.json', '/spec.json', '/yp-spec.json', '/park-data.json', '/砚坪乐_渲染器规格.json'];

/** 命中并已响应则返回 true */
export function serveWeb(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
  const isHead = req.method === 'HEAD'
  if (req.method !== 'GET' && !isHead) return false;
  const p0 = pathname === '/' ? (new URL(req.url ?? '/', 'http://x').searchParams.has('doc') ? '/editor-v49.html' : '/home.html') : pathname
  let p = p0
  try { p = decodeURIComponent(p0) } catch (e) { /* 保留原样 */ }

  // 内容寻址资产（静帧等）
  if (p.startsWith('/assets/')) {
    const base = assetsRoot();
    const f = normalize(join(base, p.slice('/assets/'.length)));
    if (!isInside(base, f) || !existsSync(f) || !statSync(f).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=31536000, immutable' });
    createReadStream(f).pipe(res);
    return true;
  }

  // 预览用的 B-roll 静帧
  if (p.startsWith('/still/')) {
    const f = normalize(join(STILLS, p.slice('/still/'.length)));
    if (!isInside(STILLS, f) || !existsSync(f) || !statSync(f).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=300' });
    createReadStream(f).pipe(res);
    return true;
  }

  if (!WEB_FILES.includes(p) && !p.startsWith('/hd/')) return false;

  const file = normalize(join(WEB, p));
  if (!isInside(WEB, file) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return true;
  }

  const hdrs = {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  } as Record<string, string>
  // 规格 JSON：强制下载而不是在浏览器里预览
  if (extname(file) === '.json') {
    const dl = basename(file)
    hdrs['Content-Disposition'] = `attachment; filename="yepingle-spec.json"; filename*=UTF-8''${encodeURIComponent(dl)}`
  }
  // gzip：单文件渲染器 6~10MB，公网裸传要 40~70s。发布时预压缩成同名 .gz（不解压不重建），
  // 客户端支持就直发压缩流。.json 例外——要带 Content-Disposition 下载，gzip 会干扰部分客户端。
  // brotli 优先：同样的 HTML，br 比 gzip 再小 15~20%（公版 2.9MB → 约 2.4MB，
  // 220KB/s 下首次打开少约 2 秒）。发布时同时生成 .br 与 .gz，两者都缺就回退原文。
  const br = file + '.br'
  const gz = file + '.gz'
  const ae = String(req.headers['accept-encoding'] ?? '')
  const has = (f: string) => existsSync(f) && statSync(f).isFile()
  // .json 默认不压缩（下载场景 Content-Disposition 会被干扰）；park-data.json 是 fetch 的演示数据，必须压
  const notJson = extname(file) !== '.json' || p === '/park-data.json'
  const useBr = notJson && ae.includes('br') && has(br)
  const useGz = !useBr && notJson && ae.includes('gzip') && has(gz)
  const served = useBr ? br : useGz ? gz : file
  const st = statSync(served)
  // ETag：内容变了（重建/重新部署）就自动变号；配合 304 让重复访问只走几十字节。
  // Cache-Control 仍保持 no-cache —— 永远拿最新，代价只是一次廉价的重验证。
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`
  if (String(req.headers['if-none-match'] ?? '') === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' })
    res.end()
    return true
  }
  hdrs['ETag'] = etag
  if (useBr) hdrs['Content-Encoding'] = 'br'
  else if (useGz) hdrs['Content-Encoding'] = 'gzip'
  hdrs['Content-Length'] = String(st.size)
  hdrs['Vary'] = 'Accept-Encoding'
  res.writeHead(200, hdrs)
  if (isHead) { res.end(); return true }
  createReadStream(served).pipe(res)
  return true;
}
