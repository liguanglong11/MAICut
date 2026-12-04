/**
 * 拼装质检（P2 最后一块）
 *
 * 增量渲染的风险不是「渲错」，而是「拼错 / 缓存脏 / 音画错位」。
 * 所以 QC 检查四件事：
 *   1. 成片帧数 = 各镜帧数之和
 *   2. 成片时长 ≈ 帧数/fps
 *   3. 有音轨时：音轨存在且时长接近
 *   4. 每镜抽帧与缓存片段对比 SSIM ≥ 0.999（验证拼装没串位）
 *
 * 不达标 → 调用方退回全片渲染。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = process.env.QC_ROOT ?? resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';

export type QcCheck = { name: string; pass: boolean; detail: string };
export type QcResult = { pass: boolean; checks: QcCheck[] };

export type QcShot = { id: string; fromFrames: number; frames: number; cacheFile: string; cacheOffset?: number; skipSsim?: boolean };

/** ffmpeg/ffprobe 的输出可能在 stderr，必须两路都取 */
const run = (file: string, args: string[]): string => {
  const r = spawnSync(file, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
};

function probeDuration(file: string): number {
  const out = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  const m = out.match(/([\d.]+)/);
  return m ? Number(m[1]) : NaN;
}

function probeFrames(file: string): number {
  const out = run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'default=nw=1:nk=1', file]);
  const m = out.match(/(\d+)/);
  return m ? Number(m[1]) : NaN;
}

function hasAudio(file: string): { present: boolean; duration: number } {
  const out = run(FFPROBE, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type,duration', '-of', 'default=nw=1', file]);
  const d = out.match(/duration=([\d.]+)/);
  return { present: /codec_type=audio/.test(out), duration: d ? Number(d[1]) : 0 };
}

/** 按「帧号」精确抽帧（避免关键帧 seek 导致取到相邻帧，SSIM 误判） */
function extractFrame(file: string, frameIndex: number, out: string) {
  run(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `select=eq(n\\,${frameIndex})`, '-vsync', '0', '-frames:v', '1', out]);
}

function ssim(a: string, b: string): number {
  const out = run(FFMPEG, ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-']);
  const m = out.match(/All:([\d.]+)/);
  return m ? Number(m[1]) : 0;
}

export function qcAssembly(opts: { video: string; shots: QcShot[]; fps: number; expectAudio: boolean; expectedFrames?: number; ssimThreshold?: number; maxSamples?: number; skipSsim?: boolean; colorMode?: boolean }): QcResult {
  const checks: QcCheck[] = [];
  const expectedFrames = opts.expectedFrames ?? opts.shots.reduce((a, s) => a + s.frames, 0);
  const expectedSec = expectedFrames / opts.fps;

  // 1) 时长
  const dur = probeDuration(opts.video);
  checks.push({
    name: 'duration',
    pass: Math.abs(dur - expectedSec) <= 0.15,
    detail: `${dur.toFixed(2)}s（期望 ${expectedSec.toFixed(2)}s）`,
  });

  // 2) 帧数（-count_frames 较慢，只做一次）
  let frames = -1;
  try {
    frames = probeFrames(opts.video);
  } catch {
    /* 容忍探测失败 */
  }
  checks.push({
    name: 'frames',
    pass: frames === expectedFrames,
    detail: `${frames}（期望 ${expectedFrames}）`,
  });

  // 3) 音轨
  if (opts.expectAudio) {
    const a = hasAudio(opts.video);
    checks.push({
      name: 'audio',
      pass: a.present && Math.abs(a.duration - expectedSec) <= 0.2,
      detail: `${a.present ? '有' : '无'}音轨 ${a.duration.toFixed(2)}s`,
    });
  }

  // 4) 抽帧 SSIM：每镜取 1 帧（>8 镜时抽样，控制耗时）
  const tmp = mkdtempSync(join(tmpdir(), 'qc-'));
  try {
    const step = Math.max(1, Math.ceil(opts.shots.length / (opts.maxSamples ?? 4)));
    let minSsim = 1;
    let worst = '';
    for (let i = 0; !opts.skipSsim && i < opts.shots.length; i += step) {
      const s = opts.shots[i];
      if (!existsSync(s.cacheFile) || s.skipSsim) continue;
      const local = Math.floor(s.frames * 0.75);
      const a = join(tmp, `a${i}.png`);
      const b = join(tmp, `b${i}.png`);
      try {
        extractFrame(opts.video, s.fromFrames + local, a);
        extractFrame(s.cacheFile, local, b);
        const v = ssim(a, b);
        if (v < minSsim) {
          minSsim = v;
          worst = s.id;
        }
      } catch {
        checks.push({ name: `ssim-${s.id}`, pass: false, detail: '抽帧失败' });
      }
    }
    checks.push({
      name: 'ssim',
      pass: minSsim >= (opts.ssimThreshold ?? (opts.colorMode ? 0.99 : 0.999)),
      detail: opts.skipSsim
        ? '跳过（流复制，帧与缓存一致）'
        : `最低 ${minSsim.toFixed(5)}${worst ? `（${worst}）` : ''}（阈值 ${(opts.ssimThreshold ?? (opts.colorMode ? 0.99 : 0.999)).toFixed(3)}${opts.colorMode ? '，调色模式' : ''}）`,
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  return { pass: checks.every((c) => c.pass), checks };
}
