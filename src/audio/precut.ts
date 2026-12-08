/**
 * 预切静音源片：物理删除静音段，再把原文档 113 镜映射到新源。
 * 与 removeSilence 的区别：不拆分 item，渲染成本回到原始量级。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { putAssetFromFile } from '../assets/store.js';
import type { DocumentT } from '../schema/document.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
export type SilentRange = { start: number; end: number };

function merged(ranges: SilentRange[], total: number): SilentRange[] {
  const rs = ranges.map((r) => ({ start: Math.max(0, r.start), end: Math.min(total, r.end) })).filter((r) => r.end - r.start > 0.02).sort((a, b) => a.start - b.start);
  const out: SilentRange[] = [];
  for (const r of rs) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + 0.01) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

function removedBefore(rs: SilentRange[], t: number): number {
  return rs.reduce((a, r) => a + Math.max(0, Math.min(t, r.end) - r.start), 0);
}

/** 生成切掉静音的源视频；返回新 src/asset 与旧→新时间映射。 */
export function cutSourceSilence(inputFile: string, ranges: SilentRange[], totalSec: number): { src: string; assetId: string; file: string; durationSec: number; map: (t: number) => number } {
  const rs = merged(ranges, totalSec);
  const segs: Array<[number, number]> = [];
  let cur = 0;
  for (const r of rs) {
    if (r.start > cur + 0.02) segs.push([cur, r.start]);
    cur = Math.max(cur, r.end);
  }
  if (cur < totalSec - 0.02) segs.push([cur, totalSec]);
  if (!segs.length) throw new Error('没有可保留的片段');
  const vf = segs.map(([a, b], i) => `[0:v]trim=start=${a.toFixed(3)}:end=${b.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`).join(';');
  const af = segs.map(([a, b], i) => `[0:a]atrim=start=${a.toFixed(3)}:end=${b.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(';');
  const vcat = `${segs.map((_, i) => `[v${i}]`).join('')}concat=n=${segs.length}:v=1:a=0[v]`;
  const acat = `${segs.map((_, i) => `[a${i}]`).join('')}concat=n=${segs.length}:v=0:a=1[a]`;
  const filter = `${vf};${af};${vcat};${acat}`;
  const dir = mkdtempSync(join(tmpdir(), 'precut-'));
  const out = join(dir, 'source.mp4');
  try {
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputFile, '-filter_complex', filter, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', out], { timeout: 300_000 });
    const put = putAssetFromFile(out, 'upload', 'mp4');
    const durationSec = +(totalSec - rs.reduce((a, r) => a + (r.end - r.start), 0)).toFixed(3);
    return { src: put.src, assetId: `src_${put.hash}`, file: put.file, durationSec, map: (t) => +(t - removedBefore(rs, t)).toFixed(3) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function rebuildAfterSourceCut(doc: DocumentT, ranges: SilentRange[], src: string, assetId: string, newDurationSec: number): DocumentT {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps || 30;
  const totalSec = (d.items as any[]).reduce((a, it) => Math.max(a, (it.from + it.durationInFrames) / fps), 0);
  const rs = merged(ranges, totalSec);
  const map = (t: number) => t - removedBefore(rs, t);
  const items: any[] = [];
  for (const it of d.items as any[]) {
    const os = it.from / fps, oe = (it.from + it.durationInFrames) / fps;
    const ns = map(os), ne = map(oe);
    if (ne - ns < 1 / fps) continue;
    const from = Math.round(ns * fps), dur = Math.max(1, Math.round(ne * fps) - from);
    const c = JSON.parse(JSON.stringify(it));
    c.from = from; c.durationInFrames = dur;
    if (c.type === 'composite' && c.kind === 'talking') {
      c.params = { ...(c.params ?? {}), src, sourceAssetId: assetId, sourceInSec: +map(Number(c.params?.sourceInSec ?? os)).toFixed(3), startFromSec: +map(Number(c.params?.startFromSec ?? os)).toFixed(3) };
    } else if (c.type === 'audio' && c.track === 't_voice') {
      c.src = src; c.assetId = assetId; c.trimIn = +map(os).toFixed(3);
    } else if (c.type === 'caption') {
      c.cues = (c.cues ?? []).map((q: any) => {
        const a = os + Number(q.from), b = os + Number(q.to);
        return { ...q, from: +(map(a) - ns).toFixed(3), to: +(map(b) - ns).toFixed(3) };
      }).filter((q: any) => q.to - q.from > 0.02);
      if (!c.cues.length) continue;
    } else if ('trimIn' in c) {
      c.trimIn = +((Number(c.trimIn ?? 0) + (map(os) - Number(c.trimIn ?? 0)))).toFixed(3);
    }
    items.push(c);
  }
  d.items = items;
  d.assets = { ...(d.assets ?? {}) };
  d.assets[assetId] = { id: assetId, hash: assetId.replace(/^src_/, ''), type: 'video', url: src, durationSec: newDurationSec, provenance: { source: 'upload', aiGenerated: false } };
  d.project.durationSec = newDurationSec;
  return d as DocumentT;
}
