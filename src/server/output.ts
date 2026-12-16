/** 生成视频归档：服务渲染完成后复制到用户指定的输出目录（NAS / 本机 均可）。 */
import { chmodSync, constants as fsConstants, copyFileSync, existsSync, mkdirSync } from 'node:fs';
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

export function publishRender(srcFile: string, opts: { doc?: any; jobId?: string; suffix?: string; dir?: string } = {}): string | null {
  if (!existsSync(srcFile)) return null;
  const dir = opts.dir ?? DEFAULT_OUTPUT_DIR;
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
  const stem = `${safe(title)}${job}${suffix}_${date}`;
  for (let n = 1; n < 10000; n++) {
    const dest = join(dir, n === 1 ? `${stem}.mp4` : `${stem}-${n}.mp4`);
    try {
      copyFileSync(srcFile, dest, fsConstants.COPYFILE_EXCL);
      try { chmodSync(dest, 0o644); } catch { /* NAS 可能不支持 chmod */ }
      return dest;
    } catch (e: any) {
      if (e?.code === 'EEXIST') continue;
      throw e;
    }
  }
  throw new Error('归档文件名冲突过多，拒绝覆盖');
}
