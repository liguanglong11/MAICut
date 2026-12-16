/**
 * 内容寻址资产库
 *
 * 问题：以前静帧写到 `remotion/public/still/<clipId>.jpg`，重跑 attach-broll 会用同名文件覆盖，
 *      旧文档引用的图片就 404 了（我们真的踩过）。
 *
 * 现在：静帧按内容 sha1 存到 `data/assets/still/<hash>.jpg`，文档引用 `assets/still/<hash>.jpg`。
 *      同名=同内容，永不失效；渲染前把整个 data/assets 拷到 remotion/public/assets。
 */
import { createHash } from 'node:crypto';
import { closeSync, constants as fsConstants, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export function dataRoot(): string {
  return resolve(process.env.MAICUT_DATA ?? join(import.meta.dirname, '../..', 'data'));
}

export function assetsDir(): string {
  return join(dataRoot(), 'assets');
}

/** 写任意资产，返回文档里用的相对 src */
export function putAsset(buf: Buffer, folder: string, ext: string): { src: string; file: string } {
  const hash = createHash('sha1').update(buf).digest('hex').slice(0, 16);
  const rel = `${folder}/${hash}.${ext}`;
  const file = join(assetsDir(), rel);
  mkdirSync(join(assetsDir(), folder), { recursive: true });
  if (!existsSync(file)) writeFileSync(file, buf);
  return { src: `assets/${rel}`, file };
}

/**
 * 从本地大文件写入资产（流式 sha1，避免整文件进内存）。
 * 同名 = 同内容；已存在则直接复用。
 */
export function putAssetFromFile(path: string, folder: string, ext: string): { src: string; file: string; hash: string; sizeBytes: number } {
  const h = createHash('sha1');
  const buf = Buffer.allocUnsafe(1 << 20);
  const fd = openSync(path, 'r');
  try {
    let n: number;
    while ((n = readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  const hash = h.digest('hex').slice(0, 16);
  const rel = `${folder}/${hash}.${ext}`;
  const file = join(assetsDir(), rel);
  mkdirSync(join(assetsDir(), folder), { recursive: true });
  if (!existsSync(file)) copyFileSync(path, file);
  return { src: `assets/${rel}`, file, hash, sizeBytes: statSync(file).size };
}

/** 写一张静帧，返回文档里用的相对 src */export function putStill(buf: Buffer): { src: string; file: string } {
  const hash = createHash('sha1').update(buf).digest('hex').slice(0, 16);
  const rel = `still/${hash}.jpg`;
  const file = join(assetsDir(), rel);
  mkdirSync(join(assetsDir(), 'still'), { recursive: true });
  if (!existsSync(file)) writeFileSync(file, buf);
  return { src: `assets/${rel}`, file };
}

export function putStillFromFile(path: string) {
  return putStill(readFileSync(path));
}

/** 渲染前同步：data/assets → <publicDir>/assets */
export function syncAssetsToPublic(publicDir: string) {
  const from = assetsDir();
  if (!existsSync(from)) return 0;
  const to = join(publicDir, 'assets');
  mkdirSync(to, { recursive: true });
  let n = 0;
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir)) {
      const src = join(dir, entry);
      const dst = join(to, rel, entry);
      if (statSync(src).isDirectory()) {
        mkdirSync(dst, { recursive: true });
        walk(src, join(rel, entry));
      } else {
        mkdirSync(join(to, rel), { recursive: true });
        copyFileSync(src, dst);
        n++;
      }
    }
  };
  walk(from, '');
  return n;
}

/**
 * 为一次渲染准备可写的 public 快照，绝不写 remotion/public 的跟踪源素材。
 * 先复制 public 模板（APFS 等支持时用写时复制），再向该目录同步 data/assets。
 * cleanup() 只删除本函数创建的临时目录。
 */
export function stageRenderPublicDir(sourcePublicDir: string): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'maicut-render-public-'));
  const copyTree = (srcDir: string, dstDir: string) => {
    for (const entry of readdirSync(srcDir)) {
      const src = join(srcDir, entry);
      const dst = join(dstDir, entry);
      if (statSync(src).isDirectory()) {
        mkdirSync(dst, { recursive: true });
        copyTree(src, dst);
      } else {
        copyFileSync(src, dst, fsConstants.COPYFILE_FICLONE);
      }
    }
  };
  copyTree(sourcePublicDir, dir);
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
