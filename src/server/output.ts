/** 生成视频归档：服务渲染完成后复制到用户指定的输出目录（NAS / 本机 均可）。 */
import { chmodSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');

/**
 * 默认归档目录。换机后 `/host` 不存在（Mac），写死会让每次出片都在 `publishRender` 抛 EACCES。
 * 优先级：`MAICUT_OUTPUT_DIR` → 有 NAS 挂载用 NAS → macOS 落「影片/MAICUT导出」→ 其他落 build/export。
 */
export function defaultOutputDir(opts: { platform?: string; hasNasMount?: boolean; home?: string; root?: string } = {}): string {
  const hasNasMount = opts.hasNasMount ?? existsSync('/host');
  if (hasNasMount) return '/host/剪辑素材/生成视频素材';
  const platform = opts.platform ?? process.platform;
  if (platform === 'darwin') return join(opts.home ?? homedir(), 'Movies', 'MAICUT导出');
  return join(opts.root ?? ROOT, 'build/export');
}

export const DEFAULT_OUTPUT_DIR = process.env.MAICUT_OUTPUT_DIR || defaultOutputDir();

function safe(s: string): string {
  return String(s || 'video').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60);
}

export function publishRender(srcFile: string, opts: { doc?: any; jobId?: string; suffix?: string } = {}): string | null {
  if (!existsSync(srcFile)) return null;
  const dir = DEFAULT_OUTPUT_DIR;
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    // 归档目录不可写不该让出片算失败：任务产物仍在 build/jobs/<id>.mp4
    return null;
  }
  const title = opts.doc?.project?.title || opts.doc?.meta?.title || 'MAICUT';
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const job = opts.jobId ? `_${safe(opts.jobId)}` : '';
  const suffix = opts.suffix ? `_${safe(opts.suffix)}` : '';
  const dest = join(dir, `${safe(title)}${job}${suffix}_${date}.mp4`);
  copyFileSync(srcFile, dest);
  try { chmodSync(dest, 0o644); } catch { /* NAS 可能不支持 chmod */ }
  return dest;
}
