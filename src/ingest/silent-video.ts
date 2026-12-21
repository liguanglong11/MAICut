/**
 * E13 candidate: silent-video ingest fallback.
 * When ASR finds no speech (music / ambient / silent video), do not fail ingestion.
 * Create a valid Document containing the whole source as one b-roll composite (no captions).
 * Gated by MAICUT_INGEST_SILENT_FALLBACK=1 in ingestVideo.
 */
import type { DocumentT } from '../schema/document.js';

export type SilentDocOpts = {
  assetId: string; assetSrc: string; assetHash: string;
  durationSec: number; width: number; height: number; fps?: number;
  aspect?: string; title?: string; sizeBytes?: number; mime?: string;
};

export function buildSilentVideoDocument(o: SilentDocOpts): DocumentT {
  const fps = o.fps ?? 30;
  const frames = Math.max(1, Math.round(o.durationSec * fps));
  const aspect = o.aspect ?? (o.height > o.width ? '9:16' : '16:9');
  const width = aspect === '9:16' ? 1080 : o.width;
  const height = aspect === '9:16' ? 1920 : o.height;
  const createdAt = new Date().toISOString();
  const vidAsset: any = {
    id: o.assetId, hash: o.assetHash, type: 'video', durationSec: o.durationSec,
    width: o.width, height: o.height, fps, url: o.assetSrc, hasAudio: false,
    ...(o.mime ? { mime: o.mime } : {}), ...(o.sizeBytes != null ? { sizeBytes: o.sizeBytes } : {}),
    provenance: { source: 'upload', aiGenerated: false },
  };
  return {
    version: '1.0',
    ...(o.title ? { meta: { title: o.title.slice(0, 80), createdAt } } : { meta: { createdAt } }),
    source: { type: 'video', refId: o.assetId, assetId: o.assetId, durationSec: o.durationSec },
    project: { aspect, width, height, fps, background: '#000000', colorSpace: 'bt709' },
    tracks: [{ id: 't_video', type: 'video', z: 10, hidden: false, muted: false }],
    assets: { [o.assetId]: vidAsset },
    items: [{
      id: 'silent_v1', type: 'composite', track: 't_video', from: 0, durationInFrames: frames,
      kind: 'broll',
      params: { src: o.assetSrc, sourceAssetId: o.assetId, sourceInSec: 0, fit: 'cover', dim: 0, startFromSec: 0 },
      reason: '静音/无口播全片（E13 回退）',
    }] as any,
  } as any;
}
