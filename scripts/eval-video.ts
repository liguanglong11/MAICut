#!/usr/bin/env tsx
/**
 * 成片评测（P0-3）
 *
 * 只做**可自动算**的指标；排版/可读性需要 VLM，留给 P1。
 * 用法：
 *   tsx scripts/eval-video.ts <video.mp4> [more.mp4 ...] [--out report.json]
 *
 * 输出：每条片的原始指标 + 5 个维度分 + 总分；同一条片两次跑结果必须一致。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

function run(bin: string, args: string[]): string {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
}

function probe(file: string) {
  if (!existsSync(file)) throw new Error(`文件不存在：${file}`);
  const j = run(FFPROBE, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  const start = j.indexOf('{');
  const end = j.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error(`ffprobe 无有效输出：${file}`);
  const d = JSON.parse(j.slice(start, end + 1)) as any;
  const v = d.streams?.find((s: any) => s.codec_type === 'video') ?? {};
  const a = d.streams?.find((s: any) => s.codec_type === 'audio');
  return {
    duration: Number(d.format?.duration ?? 0),
    sizeMB: Number(d.format?.size ?? 0) / 1048576,
    bitrateMbps: Number(d.format?.bit_rate ?? 0) / 1e6,
    width: Number(v.width ?? 0),
    height: Number(v.height ?? 0),
    fps: Number(String(v.r_frame_rate ?? '0/1').split('/').reduce((n: number, x: string, i: number) => (i === 0 ? Number(x) : n / Number(x)), 1)),
    codec: v.codec_name ?? null,
    pixFmt: v.pix_fmt ?? null,
    colorSpace: v.color_space ?? null,
    hasAudio: !!a,
  };
}

/** 响度（EBU R128）与真峰值 */
function loudness(file: string) {
  const out = run(FFMPEG, ['-nostats', '-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  // ebur128 每帧都会打一行 I:，真正的汇总在最后 —— 取最后一个匹配
  const is = [...out.matchAll(/I:\s+(-?[\d.]+)\s+LUFS/g)];
  const peaks = [...out.matchAll(/Peak:\s+(-?[\d.]+)\s+dBFS/g)];
  return {
    lufs: is.length ? Number(is[is.length - 1][1]) : null,
    truePeakDbfs: peaks.length ? Number(peaks[peaks.length - 1][1]) : null,
  };
}

/** 接近静音的时间占比 */
function silenceRatio(file: string, dur: number) {
  const out = run(FFMPEG, ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-45dB:d=0.3', '-f', 'null', '-']);
  let sum = 0;
  const starts = [...out.matchAll(/silence_start:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...out.matchAll(/silence_end:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  for (let k = 0; k < starts.length; k++) {
    const s = Math.max(0, starts[k]);
    const e = ends[k] ?? dur;
    sum += Math.max(0, Math.min(dur, e) - s);
  }
  return dur > 0 ? sum / dur : 0;
}

/** 逐帧亮度统计 → 亮度跨度 / 平段占比 / 平均对比 */
function luma(file: string) {
  const out = run(FFMPEG, [
    '-hide_banner', '-i', file,
    '-vf', 'signalstats,metadata=print:file=-',
    '-f', 'null', '-',
  ]);
  const vals = [...out.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
  const contrast = [...out.matchAll(/lavfi\.signalstats\.(?:YMIN|YMAX)=([\d.]+)/g)].map((m) => Number(m[1]));
  // YMIN/YMAX 成对出现：取每对的差作为该帧对比
  const perFrameContrast: number[] = [];
  for (let k = 0; k + 1 < contrast.length; k += 2) perFrameContrast.push(Math.abs(contrast[k + 1] - contrast[k]));
  if (!vals.length) return { frames: 0, yAvgMean: null, span: null, flatRatio: null, contrastMean: null };
  vals.sort((a, b) => a - b);
  const min = vals[0];
  const max = vals[vals.length - 1];
  const median = vals[Math.floor(vals.length / 2)];
  const flatRatio = perFrameContrast.length
    ? perFrameContrast.filter((c) => c < 40).length / perFrameContrast.length
    : null;
  const contrastMean = perFrameContrast.length
    ? perFrameContrast.reduce((a, b) => a + b, 0) / perFrameContrast.length
    : null;
  return {
    frames: vals.length,
    yAvgMean: vals.reduce((a, b) => a + b, 0) / vals.length,
    span: min > 0 ? max / min : null,
    median,
    flatRatio,
    contrastMean,
  };
}

function scoreAudio(lufs: number | null, peak: number | null, silence: number | null) {
  if (lufs == null) return { score: null, reasons: ['无音轨'] };
  const reasons: string[] = [];
  let s = 100;
  const dev = Math.abs(lufs + 14);
  if (dev > 1) {
    s -= Math.min(60, (dev - 1) * 20);
    reasons.push(`响度 ${lufs} LUFS 偏离 -14（差 ${dev.toFixed(1)}）`);
  }
  if (peak != null && peak > -1) {
    s -= Math.min(30, (peak + 1) * 60);
    reasons.push(`真峰值 ${peak} dBFS 高于 -1`);
  }
  if (silence != null && silence > 0.1) {
    s -= Math.min(40, (silence - 0.1) * 200);
    reasons.push(`静音占比 ${(silence * 100).toFixed(1)}%`);
  }
  return { score: clamp(s), reasons };
}

function scoreVisual(span: number | null, flat: number | null, contrast: number | null) {
  const reasons: string[] = [];
  let s = 100;
  if (span != null && span > 3) {
    s -= Math.min(50, (span - 3) * 15);
    reasons.push(`亮度跨度 ${span.toFixed(1)}×（>3× 像两套片子拼的）`);
  }
  if (flat != null && flat > 0.3) {
    s -= Math.min(40, (flat - 0.3) * 100);
    reasons.push(`低对比平段 ${(flat * 100).toFixed(0)}%`);
  }
  if (contrast != null && contrast < 60) {
    s -= Math.min(20, (60 - contrast) * 0.5);
    reasons.push(`平均对比 ${contrast.toFixed(0)} 偏低`);
  }
  return { score: clamp(s), reasons };
}

function scoreEncoding(e: ReturnType<typeof probe>) {
  const reasons: string[] = [];
  let s = 100;
  if (e.pixFmt && e.pixFmt !== 'yuv420p') { s -= 15; reasons.push(`像素格式 ${e.pixFmt}（应 yuv420p）`); }
  if (e.colorSpace && e.colorSpace !== 'bt709') { s -= 10; reasons.push(`色彩空间 ${e.colorSpace}（应 bt709）`); }
  if (e.bitrateMbps > 0 && e.bitrateMbps < 6) { s -= Math.min(30, (6 - e.bitrateMbps) * 5); reasons.push(`码率 ${e.bitrateMbps.toFixed(1)} Mbps 偏低`); }
  return { score: clamp(s), reasons };
}

function evalOne(file: string) {
  const meta = probe(file);
  const loud = meta.hasAudio ? loudness(file) : { lufs: null, truePeakDbfs: null };
  const sil = meta.hasAudio ? silenceRatio(file, meta.duration) : null;
  const lu = luma(file);

  const audio = scoreAudio(loud.lufs, loud.truePeakDbfs, sil);
  const visual = scoreVisual(lu.span, lu.flatRatio, lu.contrastMean);
  const encoding = scoreEncoding(meta);

  const parts = [audio.score, visual.score, encoding.score].filter((x): x is number => x != null);
  const total = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;

  return {
    file: basename(file),
    meta,
    metrics: { loudness: loud, silenceRatio: sil, luma: lu },
    scores: { audio, visual, encoding, total },
  };
}

function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 ? args[outIdx + 1] : null;
  const files = args.filter((a, i) => !a.startsWith("--") && !(outIdx >= 0 && i === outIdx + 1));
  if (!files.length) {
    console.error('用法：tsx scripts/eval-video.ts <video> [more...] [--out report.json]');
    process.exit(2);
  }
  const results = files.map(evalOne);
  for (const r of results) {
    const t = r.scores.total;
    console.log(`\n${r.file}  ${t == null ? 'N/A' : t.toFixed(0) + ' 分'}  ${r.meta.width}x${r.meta.height} ${r.meta.duration.toFixed(1)}s`);
    for (const [k, v] of Object.entries(r.scores)) {
      if (k === 'total') continue;
      const s = v as any;
      console.log(`  ${k}: ${s.score == null ? 'N/A' : s.score.toFixed(0)}${s.reasons.length ? ' — ' + s.reasons.join('；') : ''}`);
    }
  }
  if (out) writeFileSync(resolve(out), JSON.stringify(results, null, 2));
}

main();
