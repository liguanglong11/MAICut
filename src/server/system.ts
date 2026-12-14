/**
 * 部署自检：机器能力 / 依赖 / 数据目录 / 密钥状态（不返回值）。
 * 用于本地 doctor 与 /api/system；未来换设备先看这里。
 */
import { existsSync, readdirSync, readFileSync, statfsSync } from 'node:fs';
import { availableParallelism, cpus, freemem, platform, arch, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { resolveChrome } from '../render/browser.js';

const ROOT = resolve(import.meta.dirname, '../..');

function cgroupCpu(): { quotaCores: number | null; raw: string | null } {
  try {
    const raw = readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim();
    const [q, p] = raw.split(/\s+/).map(Number);
    return { quotaCores: q > 0 && p > 0 ? +(q / p).toFixed(2) : null, raw };
  } catch {
    return { quotaCores: null, raw: null };
  }
}

function keyConfigured(): boolean {
  if (process.env.DASHSCOPE_API_KEY) return true;
  try { return /^API_KEY=.+/m.test(readFileSync(join(ROOT, '.env.local'), 'utf8')); } catch { return false; }
}

/** 字体库：remotion/public/assets/fonts 下真实字体文件数（NAS 上 38 个；新机默认 0，回退系统字体）。 */
function fontCount(): number {
  const dir = join(ROOT, 'remotion/public/assets/fonts');
  try {
    return readdirSync(dir).filter((f) => /\.(otf|ttf|ttc)$/i.test(f)).length;
  } catch {
    return 0;
  }
}

type Check = { name: string; ok: boolean; detail: string; warn?: boolean };

export type SystemInfo = ReturnType<typeof systemInfo>;

export function systemInfo() {
  const cpu = cgroupCpu();
  const cores = cpus().length;
  const available = typeof availableParallelism === 'function' ? availableParallelism() : cores;
  const memTotal = totalmem();
  const memFree = freemem();
  let disk: { freeGB: number | null; totalGB: number | null } = { freeGB: null, totalGB: null };
  try {
    const s = statfsSync(dataRoot());
    disk = { freeGB: +(s.bavail * s.bsize / 1e9).toFixed(1), totalGB: +(s.blocks * s.bsize / 1e9).toFixed(1) };
  } catch { /* 非 POSIX/无权限 */ }
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const chrome = resolveChrome({ root: ROOT });
  const fonts = fontCount();
  const checks: Check[] = [
    { name: 'node', ok: nodeMajor >= 20, detail: process.version },
    { name: 'ffmpeg', ok: existsSync(join(ROOT, 'bin/ffmpeg')), detail: 'bin/ffmpeg' },
    { name: 'ffprobe', ok: existsSync(join(ROOT, 'bin/ffprobe')), detail: 'bin/ffprobe' },
    // 没下浏览器不算错：首次渲染 Remotion 会自己下载（约 171MB），只是要等
    {
      name: 'remotion-browser',
      ok: true,
      warn: chrome.path == null,
      detail: chrome.path ? `${chrome.source} · ${chrome.path}` : chrome.detail,
    },
    // 字体缺失只会回退系统字体（不致命），但花字/字幕的字体选择会失效
    {
      name: 'fonts',
      ok: true,
      warn: fonts === 0,
      detail: fonts ? `${fonts} 个字体文件` : '0 个（回退系统字体；拷 remotion/public/assets/fonts 或跑 scripts/install-fonts.sh）',
    },
    { name: 'data-dir', ok: existsSync(dataRoot()), detail: dataRoot() },
    // 没 key 不判死：纯渲染/编辑照常，只有 TTS/ASR/i2v/口型在调用时才报错
    {
      name: 'dashscope-key',
      ok: true,
      warn: !keyConfigured(),
      detail: keyConfigured() ? 'configured' : 'missing（TTS/ASR/i2v/口型不可用；纯渲染/编辑不受影响）',
    },
    { name: 'disk', ok: disk.freeGB == null || disk.freeGB >= 2, detail: disk.freeGB == null ? 'unknown' : `${disk.freeGB}GB free` },
  ];
  return {
    ok: checks.every((c) => c.ok),
    platform: platform(), arch, node: process.version,
    cpu: { cores, available, cgroupQuotaCores: cpu.quotaCores, cgroupRaw: cpu.raw },
    memory: { totalGB: +(memTotal / 1e9).toFixed(1), freeGB: +(memFree / 1e9).toFixed(1) },
    disk,
    chrome: { path: chrome.path, source: chrome.source },
    fonts,
    checks,
    render: {
      concurrency: process.env.RENDER_CONCURRENCY ?? 'auto',
      x264Preset: process.env.RENDER_X264_PRESET ?? 'veryfast',
      videoThreads: Number(process.env.RENDER_VIDEO_THREADS ?? 1),
      frameSeq: process.env.RENDER_FRAME_SEQ === '1',
      scale: process.env.RENDER_SCALE ?? '1 (API quality 可覆盖)',
    },
    dataDir: dataRoot(),
  };
}
