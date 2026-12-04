/**
 * P8 资产级增强：对已有 asset 再处理，默认只产出新资产（A/B），replace=true 才改文档引用。
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { putAssetFromFile } from '../assets/store.js';
import { resolveAssetPath } from '../export/draft.js';
import { enhanceAudioFile, enhanceVideo, noiseFloorDb, videoSsim } from '../media/enhance.js';
import type { DocumentT } from '../schema/document.js';

export type EnhanceMetrics = { noiseFloorBeforeDb?: number | null; noiseFloorAfterDb?: number | null; noiseFloorDeltaDb?: number | null; videoSsim?: number | null };

export function enhanceDocAsset(doc: DocumentT, assetId: string, ops: string[], opts: { replace?: boolean } = {}) {
  const asset: any = (doc.assets as any)[assetId];
  if (!asset) throw Object.assign(new Error(`asset 不存在：${assetId}`), { code: 'ASSET_NOT_FOUND', http: 404 });
  const file = resolveAssetPath(asset.url);
  if (!file) throw Object.assign(new Error(`asset 文件不存在：${asset.url}`), { code: 'ASSET_FILE_MISSING', http: 404 });
  const set = new Set(ops.map((x) => String(x)));
  const isAudio = asset.type === 'audio';
  const isVideo = asset.type === 'video';
  if (!isAudio && !isVideo) throw Object.assign(new Error('只支持 video/audio 资产'), { code: 'UNSUPPORTED_ASSET', http: 422 });
  const enhancements: string[] = [];
  const warnings: string[] = [];
  const metrics: EnhanceMetrics = {};
  const tmp = mkdtempSync(join(tmpdir(), 'maicut-enh-'));
  try {
    let out: string;
    if (isAudio) {
      const aopts = { denoise: set.has('denoise') || set.size === 0, loudnorm: set.has('loudnorm') || set.size === 0, gate: set.has('gate'), deesser: set.has('deesser'), eq: set.has('eq') };
      if (aopts.denoise) enhancements.push('audio:afftdn');
      if (aopts.gate) enhancements.push('audio:agate');
      if (aopts.deesser) enhancements.push('audio:deesser');
      if (aopts.eq) enhancements.push('audio:eq');
      if (aopts.loudnorm) enhancements.push('audio:loudnorm');
      metrics.noiseFloorBeforeDb = noiseFloorDb(file);
      out = enhanceAudioFile(file, join(tmp, 'enhanced.wav'), aopts);
      metrics.noiseFloorAfterDb = noiseFloorDb(out);
      if (metrics.noiseFloorBeforeDb != null && metrics.noiseFloorAfterDb != null) {
        metrics.noiseFloorDeltaDb = +(metrics.noiseFloorBeforeDb - metrics.noiseFloorAfterDb).toFixed(1);
        if (metrics.noiseFloorDeltaDb < 3) warnings.push(`噪声底仅降低 ${metrics.noiseFloorDeltaDb}dB（目标 ≥3dB）`);
      }
    } else {
      const vopts = { stabilize: set.has('stabilize'), denoise: set.has('denoise'), sharpen: set.has('sharpen') };
      if (!vopts.stabilize && !vopts.denoise && !vopts.sharpen) throw Object.assign(new Error('视频 ops 为空'), { code: 'EMPTY_OPS', http: 422 });
      if (vopts.stabilize) enhancements.push('video:vidstab');
      if (vopts.denoise) enhancements.push('video:hqdn3d');
      if (vopts.sharpen) enhancements.push('video:unsharp');
      out = enhanceVideo(file, join(tmp, 'enhanced.mp4'), vopts);
      metrics.videoSsim = videoSsim(file, out);
      if (metrics.videoSsim != null && metrics.videoSsim < 0.95) warnings.push(`视频 SSIM ${metrics.videoSsim} <0.95，增强可能导致明显画质下降`);
    }
    const put = putAssetFromFile(out, 'enhanced', isAudio ? 'wav' : 'mp4');
    const newId = `enh_${put.hash}`;
    const next: any = JSON.parse(JSON.stringify(doc));
    next.assets[newId] = {
      ...asset, id: newId, hash: put.hash, url: put.src,
      provenance: { ...(asset.provenance ?? {}), derivedFrom: assetId, enhancements, enhancedBy: 'ffmpeg', aiGenerated: false },
    };
    if (opts.replace) {
      const oldUrl = asset.url;
      for (const it of next.items as any[]) {
        if (it.params?.src === oldUrl) it.params.src = put.src;
        if (it.params?.sourceAssetId === assetId) it.params.sourceAssetId = newId;
        if (it.assetId === assetId) it.assetId = newId;
        if (it.src === oldUrl) it.src = put.src;
      }
      if (next.source?.assetId === assetId) next.source.assetId = newId;
      if (next.project?.avatar?.assetId === assetId) next.project.avatar.assetId = newId;
    }
    return { doc: next, assetId: newId, src: put.src, enhancements, warnings, metrics: Object.keys(metrics).length ? metrics : undefined };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
