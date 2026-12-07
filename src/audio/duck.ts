/**
 * BGM 人声避让：按 t_voice 区间切分 BGM，段内降音量，句间回抬。
 * 不依赖外部 sidechain；结果仍是普通 audio items，渲染/导出都能消费。
 */
import type { DocumentT } from '../schema/document.js';

export function duckBgm(doc: DocumentT, opts: { low?: number; high?: number; fadeSec?: number } = {}): { doc: DocumentT; changed: string[]; segments: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps || 30;
  const low = opts.low ?? 0.04;
  const high = opts.high ?? 0.1;
  const fade = opts.fadeSec ?? 0.08;
  const voices = (d.items as any[])
    .filter((i) => i.type === 'audio' && i.track === 't_voice')
    .map((i) => [i.from, i.from + i.durationInFrames] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [a, b] of voices) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1] + 2) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  if (!merged.length) return { doc: d, changed: [], segments: 0 };
  const bgm = (d.items as any[]).filter((i) => i.type === 'audio' && i.track === 't_music');
  if (!bgm.length) return { doc: d, changed: [], segments: 0 };
  const changed: string[] = [];
  const out: any[] = [];
  for (const it of bgm) {
    const start = it.from;
    const end = it.from + it.durationInFrames;
    const cuts = new Set<number>([start, end]);
    for (const [a, b] of merged) {
      if (a > start && a < end) cuts.add(a);
      if (b > start && b < end) cuts.add(b);
    }
    const points = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      if (b <= a) continue;
      const mid = (a + b) / 2;
      const inVoice = merged.some(([x, y]) => mid >= x && mid < y);
      const id = `${it.id}_duck_${i + 1}`;
      out.push({ ...it, id, from: a, durationInFrames: b - a, trimIn: +((Number(it.trimIn ?? 0) + (a - it.from) / fps).toFixed(3)), volume: inVoice ? low : high, fadeInSec: fade, fadeOutSec: fade });
      changed.push(id);
    }
  }
  d.items = [...(d.items as any[]).filter((i) => !(i.type === 'audio' && i.track === 't_music')), ...out];
  return { doc: d as DocumentT, changed, segments: out.length };
}
