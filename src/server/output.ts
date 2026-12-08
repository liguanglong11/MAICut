/** 生成视频归档：服务渲染完成后复制到用户指定的 NAS 目录。 */
import { chmodSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_OUTPUT_DIR = process.env.MAICUT_OUTPUT_DIR || '/host/剪辑素材/生成视频素材';

function safe(s: string): string {
  return String(s || 'video').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60);
}

export function publishRender(srcFile: string, opts: { doc?: any; jobId?: string; suffix?: string } = {}): string | null {
  if (!existsSync(srcFile)) return null;
  const dir = DEFAULT_OUTPUT_DIR;
  mkdirSync(dir, { recursive: true });
  const title = opts.doc?.project?.title || opts.doc?.meta?.title || 'MAICUT';
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const job = opts.jobId ? `_${safe(opts.jobId)}` : '';
  const suffix = opts.suffix ? `_${safe(opts.suffix)}` : '';
  const dest = join(dir, `${safe(title)}${job}${suffix}_${date}.mp4`);
  copyFileSync(srcFile, dest);
  try { chmodSync(dest, 0o644); } catch { /* NAS 可能不支持 chmod */ }
  return dest;
}
