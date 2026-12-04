/**
 * 带转场的拼装
 *
 * 约定（交叉转场）：
 *   镜头 i 与上一镜重叠 d 帧（d = transitionIn.dur × fps）
 *   每镜可见部分 = duration - 自己的 d（与上一镜重叠）- 下一镜的 d（与下一镜重叠）
 *   重叠区用 xfade 混合段补上（长度 = d）
 *
 * 总帧数 = Σ(各镜可见帧) + Σ(混合段帧) = Σduration - Σd
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = process.env.MAIF_FFMPEG_ROOT ?? resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

/** 我们的转场类型 → ffmpeg xfade 的 transition 名 */
export const XFADE_MAP: Record<string, string> = {
  none: 'fade',
  fade: 'fade',
  slideUp: 'slideup',
  slideDown: 'slidedown',
  slideLeft: 'slideleft',
  slideRight: 'slideright',
  wipeLeft: 'wipeleft',
  wipeRight: 'wiperight',
  wipeUp: 'wipeup',
  wipeDown: 'wipedown',
  flip: 'smoothleft',
  clockWipe: 'circleopen',
  iris: 'circleclose',
  zoomIn: 'zoomin',
  zoomOut: 'fade',
  zoomBlur: 'hblur',
  glitch: 'dissolve',
  pixelize: 'pixelize',
  circleWipe: 'circlecrop',
  // P4 补齐 6 种：ffmpeg 没有同名效果，映射到最接近的 xfade
  pinwheel: 'radial',
  burn: 'fadeblack',
  ripple: 'hblur',
  bookFlip: 'hlslice',
  crossWarp: 'dissolve',
  swap: 'coverleft',
};

export function xfadeName(type: string | undefined): string {
  return XFADE_MAP[type ?? 'fade'] ?? 'fade';
}

export type ShotPlan = {
  id: string;
  file: string;
  from: number;
  duration: number;
  transitionIn?: { type: string; dur: number };
};

export type AssembleResult = { video: string; segments: string[]; expectedFrames: number; blended: number };

export function assembleWithTransitions(plan: ShotPlan[], outDir: string, fps: number): AssembleResult {
  mkdirSync(outDir, { recursive: true });
  const ordered = [...plan].sort((a, b) => a.from - b.from);
  const segments: string[] = [];
  let expectedFrames = 0;
  let blended = 0;

  // 没有转场：直接流复制拼接，不重编码
  if (!ordered.some((s) => s.transitionIn)) {
    const list = join(outDir, 'concat.txt');
    const video = join(outDir, 'video-only.mp4');
    writeFileSync(list, ordered.map((s) => `file '${s.file}'`).join('\n'));
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);
    return { video, segments: ordered.map((s) => s.file), expectedFrames: ordered.reduce((a, s) => a + s.duration, 0), blended: 0 };
  }

  const trimSeg = (clip: string, startFrame: number, frames: number, name: string) => {
    const out = join(outDir, `${name}.mp4`);
    execFileSync(FFMPEG, [
      '-y', '-hide_banner', '-loglevel', 'error', '-i', clip,
      '-vf', `trim=start_frame=${startFrame}:end_frame=${startFrame + frames},setpts=PTS-STARTPTS`,
      '-an', '-vsync', '0', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', out,
    ]);
    return out;
  };

  ordered.forEach((shot, i) => {
    const d = i > 0 && shot.transitionIn ? Math.round(shot.transitionIn.dur * fps) : 0;
    const next = ordered[i + 1];
    const nextD = next?.transitionIn ? Math.round(next.transitionIn.dur * fps) : 0;
    const headTrim = d;
    const tailTrim = nextD;
    const frames = shot.duration - headTrim - tailTrim;

    if (i > 0 && d > 0) {
      const prev = ordered[i - 1];
      const aTail = trimSeg(prev.file, prev.duration - d, d, `xa_${shot.id}`);
      const bHead = trimSeg(shot.file, 0, d, `xb_${shot.id}`);
      const blend = join(outDir, `blend_${shot.id}.mp4`);
      execFileSync(FFMPEG, [
        '-y', '-hide_banner', '-loglevel', 'error', '-i', aTail, '-i', bHead,
        '-filter_complex', `[0:v][1:v]xfade=transition=${xfadeName(shot.transitionIn?.type)}:duration=${(d / fps).toFixed(3)}:offset=0[v]`,
        '-map', '[v]', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', blend,
      ]);
      segments.push(blend);
      expectedFrames += d;
      blended += 1;
    }

    if (frames > 0) {
      segments.push(trimSeg(shot.file, headTrim, frames, `s_${shot.id}`));
      expectedFrames += frames;
    }
  });

  const video = join(outDir, 'video-only.mp4');
  const list = join(outDir, 'concat.txt');
  writeFileSync(list, segments.map((f) => `file '${f}'`).join('\n'));
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);

  return { video, segments, expectedFrames, blended };
}
