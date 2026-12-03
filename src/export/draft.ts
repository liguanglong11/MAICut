/**
 * 文档 → 剪映草稿（zip）
 *
 * 复用源码包里的零依赖导出器：每个镜头出一张静帧（从单镜缓存裁一帧），
 * 配音按绝对秒数钉在时间轴，字幕用镜头内 caption 文本。
 * 局限：镜头在草稿里是静帧（保留构图与字幕），动效需在剪映里重做。
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { shotFingerprint } from '../render/fingerprint.js';
import type { DocumentT } from '../schema/document.js';

const require = createRequire(import.meta.url);
const { build, packZip } = require('./jianying/jianying.cjs');
const { Canvas } = require('./jianying/jy_png.cjs');

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const PUBLIC = join(ROOT, 'remotion/public');
const CACHE = join(ROOT, 'build/cache');

function resolveAudio(src: string): string | null {
  const candidates = src.startsWith('assets/') ? [join(dataRoot(), src), join(PUBLIC, src)] : [join(PUBLIC, src), join(dataRoot(), 'assets', src)];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

export type DraftResult = { zip: Buffer; name: string; stats: any; warnings: string[] };

export function buildCfg(doc: DocumentT): { cfg: any; assets: Record<string, Buffer>; warnings: string[]; shots: any[] } {
  const fps = doc.project.fps;
  const W = doc.project.width;
  const H = doc.project.height;
  const items = doc.items as any[];
  const shots = items.filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const caps = items.filter((i) => i.type === 'caption');
  const assets: Record<string, Buffer> = {};
  const warnings: string[] = [];
  const shotCfg: any[] = [];

  shots.forEach((s, i) => {
    const dur = s.durationInFrames / fps;
    let narration = '';
    for (const c of caps) {
      if (c.from < s.from + s.durationInFrames && c.from + c.durationInFrames > s.from) {
        narration += (c.cues ?? []).map((q: any) => q.text ?? '').join('，');
      }
    }
    const img = `shot_${i}.png`;
    const fp = shotFingerprint(doc as any, s.id);
    const clip = join(CACHE, `${fp}.mp4`);
    if (existsSync(clip)) {
      const png = join(ROOT, 'build/draft-tmp', `${s.id}.png`);
      mkdirSync(join(ROOT, 'build/draft-tmp'), { recursive: true });
      execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.min(dur * 0.5, dur - 0.05)), '-i', clip, '-frames:v', '1', png]);
      assets[img] = require('node:fs').readFileSync(png);
    } else {
      warnings.push(`镜头 ${s.id} 无缓存片段，用黑底占位（先出片一次再导出更佳）`);
      const cv = new Canvas(W, H);
      assets[img] = cv.toPNG();
    }
    shotCfg.push({ id: s.id, kind: 'still_kenburns', dur, img, narration: narration.trim(), zoom0: 1, zoom1: 1.02 });
  });

  const voItems = items.filter((i) => i.type === 'audio' && i.track === 't_voice' && i.src).sort((a, b) => a.from - b.from);
  const voiceover: any[] = [];
  voItems.forEach((a, i) => {
    const file = resolveAudio(String(a.src));
    if (!file) { warnings.push(`配音缺失：${a.src}`); return; }
    const name = `vo_${i}_${basename(file)}`;
    assets[name] = require('node:fs').readFileSync(file);
    voiceover.push({ file: name, fromSec: a.from / fps, dur: a.durationInFrames / fps, volume: a.volume ?? 1 });
  });

  const music = items.find((i) => i.type === 'audio' && i.track === 't_music' && i.src);
  const audio: any = { voiceover };
  if (music) {
    const file = resolveAudio(String(music.src));
    if (file) { assets[`bgm_${basename(file)}`] = require('node:fs').readFileSync(file); audio.bgm = `bgm_${basename(file)}`; audio.bgmVolume = music.volume ?? 0.15; }
  }

  const cfg: any = {
    project: { width: W, height: H },
    global: {
      accent: '#3DFF7C',
      transition: { type: 'fade', dur: 0.4 },
      subtitle: { size: 34, bottomNorm: 0.06, color: '#ffffff', bold: true, in: 'slideUp' },
    },
    shots: shotCfg,
    audio,
  };
  // 导出器从 global.audio 读配音/BGM
  cfg.global.audio = audio;
  return { cfg, assets, warnings, shots: shotCfg };
}

export async function exportJianying(docId: string, doc: DocumentT): Promise<DraftResult> {
  const { cfg, assets, warnings } = buildCfg(doc);
  const result = await build(cfg, { assets, name: `MAICut ${docId}`, draftId: docId.toUpperCase().replace(/[^A-Z0-9]/g, '') || undefined });
  const zipRes = packZip(result, `${docId}-jianying.zip`);
  return { zip: zipRes.data, name: zipRes.name, stats: result.stats, warnings: [...warnings, ...(result.warn ?? [])] };
}
