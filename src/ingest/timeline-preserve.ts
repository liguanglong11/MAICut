/**
 * E11 fix candidate: keep the whole source duration when an ASR-driven document is built.
 *
 * The historical ingest built one talking composite per ASR sentence and a timeline whose
 * length was the sum of those sentences — losing the pre-roll (before the first word) and the
 * tail (after the last sentence). This helper adds those two source-only segments and shifts
 * all existing items by the pre-roll, so the document timeline covers [0, source.durationSec].
 *
 * It does NOT change ASR boundaries, captions, audio, or the original sentences.
 * It is enabled in ingestVideo via MAICUT_INGEST_TAIL_FIX=1 (candidate, not default).
 */
import type { DocumentT } from '../schema/document.js';

export function preserveFullDuration(doc: DocumentT): DocumentT {
  const fps = (doc.project?.fps ?? 30) as number;
  const sourceDur = (doc.source?.durationSec ?? 0) as number;
  const totalFrames = Math.round(sourceDur * fps);
  const items = doc.items as any[];
  const comps = items.filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  if (!comps.length || !totalFrames) return doc;

  const firstStart = Number(comps[0]?.params?.startFromSec ?? 0);
  const oldEnd = items.reduce((m, i) => Math.max(m, (i.from ?? 0) + (i.durationInFrames ?? 0)), 0);
  const leadFrames = Math.max(0, Math.min(totalFrames - oldEnd, Math.round(firstStart * fps)));
  const shifted = items.map((i) => ({ ...i, from: (i.from ?? 0) + leadFrames }));
  const newEnd = oldEnd + leadFrames;
  const tailFrames = Math.max(0, totalFrames - newEnd);
  if (leadFrames <= 0 && tailFrames <= 0) return doc;
  const base = shifted[0] as any;
  const added: any[] = [];
  if (leadFrames > 0) {
    added.push({
      id: 'lead', type: 'composite', track: 't_video', from: 0, durationInFrames: leadFrames,
      kind: 'talking',
      params: { ...(base.params ?? {}), sourceInSec: 0, startFromSec: 0 },
      reason: '片头原片（无语音）',
    });
    added.push({
      id: 'vo_lead', type: 'audio', track: 't_voice', from: 0, durationInFrames: leadFrames,
      trimIn: 0, assetId: doc.assets ? Object.keys(doc.assets).find((k) => (doc.assets as any)[k]?.type === 'audio') : undefined,
      volume: 1,
    });
  }
  if (tailFrames > 0) {
    const tailStart = Math.max(0, sourceDur - tailFrames / fps);
    added.push({
      id: 'tail', type: 'composite', track: 't_video', from: newEnd, durationInFrames: tailFrames,
      kind: 'talking',
      params: { ...(base.params ?? {}), sourceInSec: +tailStart.toFixed(3), startFromSec: +tailStart.toFixed(3) },
      reason: '片尾原片（无语音）',
    });
    added.push({
      id: 'vo_tail', type: 'audio', track: 't_voice', from: newEnd, durationInFrames: tailFrames,
      trimIn: +tailStart.toFixed(3),
      assetId: doc.assets ? Object.keys(doc.assets).find((k) => (doc.assets as any)[k]?.type === 'audio') : undefined,
      volume: 1,
    });
  }
  // speechSegments / shotAudit: expose the distinction without relabelling ASR sentences as shots
  return { ...doc, items: [...added, ...shifted] as any };
}
