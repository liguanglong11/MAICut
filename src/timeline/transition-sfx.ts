/**
 * 转场音效：在每个镜头切点加 whoosh
 *
 * 规则：
 *   - 切点 = 除第一镜外的每个 composite.from
 *   - 音效起点提前 0.15s（听感上更贴切点）
 *   - 切点 ±0.5s 内已有 t_sfx 就跳过（避免重复，也避开片头/片尾音效）
 */
import type { DocumentT } from '../schema/document.js';
import { createHash } from 'node:crypto';
import { ensureSfx } from '../templates/sfx.js';

export type TransitionSfxResult = { doc: DocumentT; changed: string[]; added: number };

export function addTransitionSfx(doc: DocumentT, opts: { volume?: number; leadSec?: number; maxSec?: number } = {}): TransitionSfxResult {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps;
  const shots = (d.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const cuts = shots.slice(1).map((s) => s.from);
  if (!cuts.length) return { doc: d, changed: [], added: 0 };

  const sfx = ensureSfx('whoosh');
  const assetId = 'sfx_whoosh';
  if (!d.assets[assetId]) {
    d.assets[assetId] = {
      id: assetId,
      hash: createHash('sha1').update(sfx.src).digest('hex').slice(0, 16),
      type: 'audio',
      durationSec: sfx.durationSec,
      provenance: { source: 'library', aiGenerated: false },
    };
  }
  if (!d.tracks.find((t: any) => t.id === 't_sfx')) d.tracks.push({ id: 't_sfx', type: 'audio', z: 0 });

  const lead = Math.round((opts.leadSec ?? 0.15) * fps);
  const maxDur = Math.round((opts.maxSec ?? 0.45) * fps);
  const changed: string[] = [];
  let added = 0;

  for (const b of cuts) {
    const near = (d.items as any[]).some((i) => i.track === 't_sfx' && Math.abs(i.from - b) < 0.5 * fps);
    if (near) continue;
    const id = `tsfx_${b}`;
    if ((d.items as any[]).some((i) => i.id === id)) continue;
    d.items.push({
      id,
      type: 'audio',
      track: 't_sfx',
      from: Math.max(0, b - lead),
      durationInFrames: Math.min(maxDur, Math.round(sfx.durationSec * fps)),
      assetId,
      src: sfx.src,
      volume: opts.volume ?? 0.5,
    });
    changed.push(id);
    added += 1;
  }

  return { doc: d as DocumentT, changed, added };
}
