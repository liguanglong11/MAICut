/** 视频混剪 v1：本地视频片段 → broll 镜头 + 原声轨的文档。 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { createDoc, renameDoc, type Entry } from '../server/store.js';
import { putAssetFromFile } from '../assets/store.js';
import { resolveAssetPath } from '../export/draft.js';
import { probeMedia } from '../export/draft.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');

export type MixClipInput = { assetId: string; inSec?: number; outSec?: number; volume?: number };
export type MixInput = { title?: string; aspect?: '9:16' | '16:9'; clips: MixClipInput[]; fps?: number };

function assetHash(file: string): string {
  // 视频资产不做内容寻址复制：用路径+大小+修改时间生成稳定键
  const st = statSync(file);
  return createHash('sha1').update(`${file}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 16);
}

export function buildMixProject(input: MixInput): Entry {
  const clips = Array.isArray(input.clips) ? input.clips : [];
  if (!clips.length) throw Object.assign(new Error('至少选择一个视频片段'), { http: 400, code: 'NO_CLIPS' });
  const aspect = input.aspect === '16:9' ? '16:9' : '9:16';
  const width = aspect === '16:9' ? 1920 : 1080;
  const height = aspect === '16:9' ? 1080 : 1920;
  const fps = input.fps ?? 30;
  const assets: Record<string, any> = {};
  const items: any[] = [];
  const tmp = mkdtempSync(join(tmpdir(), 'maicut-mix-'));
  let from = 0;
  try {
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const file = resolveAssetPath(String(c.assetId ?? ''));
      if (!file) throw Object.assign(new Error(`素材不存在：${c.assetId}`), { http: 400, code: 'ASSET_NOT_FOUND' });
      const info = probeMedia(file, width, height);
      if (!info) throw Object.assign(new Error(`无法读取视频：${c.assetId}`), { http: 400, code: 'PROBE_FAILED' });
      const inSec = Math.max(0, Number(c.inSec ?? 0) || 0);
      const outSec = Math.min(info.durationSec, Number(c.outSec ?? info.durationSec) || info.durationSec);
      if (!(outSec > inSec + 0.05)) throw Object.assign(new Error(`片段 ${i + 1} 入点/出点无效`), { http: 400, code: 'BAD_TRIM' });
      const dur = outSec - inSec;
      const frames = Math.max(1, Math.round(dur * fps));
      const stored = putAssetFromFile(file, 'video', extname(file).replace(/^\./, '') || 'mp4');
      const assetId = `mix_${i}_${assetHash(file)}`;
      assets[assetId] = { id: assetId, hash: stored.hash, type: 'video', url: stored.src, durationSec: info.durationSec, width: info.width, height: info.height, fps: info.fps, mime: 'video/mp4', sizeBytes: stored.sizeBytes };
      items.push({
        id: `s${i + 1}`, type: 'composite', track: 't_video', from, durationInFrames: frames, kind: 'broll',
        params: { src: stored.src, fit: 'cover', dim: 0.05, startFromSec: +inSec.toFixed(3), clipDurSec: +dur.toFixed(3), loop: false },
        sourceAssetId: assetId,
      });
      // 抽原声；无声素材跳过
      const wav = join(tmp, `a${i}.wav`);
      try {
        execFileSync(FFMPEG, ['-y', '-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '48000', '-t', String(dur), '-ss', String(inSec), wav], { maxBuffer: 32 * 1024 * 1024, timeout: 120000 });
        if (existsSync(wav)) {
          const aput = putAssetFromFile(wav, 'vo', 'wav');
          const audioAsset = `mix_audio_${i}_${aput.hash}`;
          assets[audioAsset] = { id: audioAsset, hash: aput.hash, type: 'audio', url: aput.src, durationSec: +dur.toFixed(3), mime: 'audio/wav', sizeBytes: aput.sizeBytes };
          items.push({ id: `a${i + 1}`, type: 'audio', track: 't_voice', from, durationInFrames: frames, assetId: audioAsset, src: aput.src, trimIn: 0, volume: Math.max(0, Math.min(2, Number(c.volume ?? 1))) });
        }
      } catch { /* 静音片段 */ }
      from += frames;
    }
    const doc: any = {
      version: '1.0',
      source: { type: 'video' },
      project: { aspect, width, height, fps, background: '#000000', colorSpace: 'bt709' },
      tracks: [{ id: 't_video', type: 'video', z: 0, hidden: false, muted: false }, { id: 't_voice', type: 'audio', z: 0, hidden: false, muted: false }],
      assets,
      items,
      meta: { title: String(input.title ?? '').trim() || '视频混剪' },
    };
    const entry = createDoc(doc);
    if (doc.meta.title) renameDoc(entry.id, doc.meta.title);
    return entry;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
