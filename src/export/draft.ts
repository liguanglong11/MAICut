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
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
const PUBLIC = join(ROOT, 'remotion/public');
const CACHE = join(ROOT, 'build/cache');

function resolveAudio(src: string): string | null {
  const candidates = src.startsWith('assets/') ? [join(dataRoot(), src), join(PUBLIC, src)] : [join(PUBLIC, src), join(dataRoot(), 'assets', src)];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

export type DraftResult = { zip: Buffer; name: string; stats: any; warnings: string[] };

const HL = '#3DFF7C';
function runsOf(text: string, highlights: string[], base: string): Array<{ text: string; color: string }> {
  if (!text || !highlights.length) return [];
  const marks = [...new Set(highlights)].filter(Boolean).sort((a, b) => b.length - a.length);
  const esc = marks.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(${esc})`, 'g');
  return String(text).split(re).filter(Boolean).map((part) => ({ text: part, color: marks.includes(part) ? HL : base }));
}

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
    const probeDims = (file: string): { width: number; height: number } => {
      try {
        const out = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file], { encoding: 'utf8' });
        const j = JSON.parse(out);
        return { width: Number(j.streams?.[0]?.width) || W, height: Number(j.streams?.[0]?.height) || H };
      } catch {
        return { width: W, height: H };
      }
    };
    let narration = '';
    let narrationEn = '';
    let subSize = 0;
    let subColor = '#ffffff';
    let subStroke = 0;
    let subStrokeColor = '#000000';
    let subBg: any = null;
    let highlightWords: string[] = [];
    let subIn: string | null = null;
    let karaoke = false;
    let words: Array<{ w: string; from: number; to: number }> = [];
    for (const c of caps) {
      if (c.from < s.from + s.durationInFrames && c.from + c.durationInFrames > s.from) {
        narration += (c.cues ?? []).map((q: any) => q.text ?? '').join('，');
        if (c.bilingual !== false) {
          narrationEn += (c.cues ?? []).filter((q: any) => q.bilingual !== false).map((q: any) => q.textEn ?? '').filter(Boolean).join(' ');
        }
        const cueHit = (c.cues ?? []).find((q: any) => c.from + q.from * fps <= s.from && c.from + q.to * fps > s.from) ?? (c.cues ?? [])[0];
        if (cueHit?.highlights?.length) highlightWords = cueHit.highlights;
        if (c.inAnim && c.inAnim !== 'none') subIn = String(c.inAnim);
        if (c.karaoke === true && Array.isArray(cueHit?.words) && cueHit.words.length > 1) {
          karaoke = true;
          words = cueHit.words.map((w: any) => ({
            w: String(w.w ?? ''),
            from: Math.max(0, (c.from + Number(w.from) * fps - s.from) / fps),
            to: Math.max(0, (c.from + Number(w.to) * fps - s.from) / fps),
          }));
        }
        const st = { ...(c.style ?? {}), ...(cueHit?.style ?? {}) };
        subSize = Math.round(Number(st.sizePct ?? 0.06) * Math.min(W, H));
        subColor = String(st.color ?? '#ffffff');
        subStroke = Number(st.strokePct ?? 0) * Math.min(W, H);
        subStrokeColor = String(st.strokeColor ?? '#000000');
        const op = Number(st.bgOpacity ?? 0);
        subBg = op > 0 ? { color: String(st.bgColor ?? '#000000'), alpha: op, radius: Number(st.bgRadius ?? 0.2), height: 0.3, width: 0.3 } : null;
      }
    }
    const fp = shotFingerprint(doc as any, s.id);
    const clip = join(CACHE, `${fp}.mp4`);
    if (existsSync(clip)) {
      const name = `shot_${i}.mp4`;
      assets[name] = require('node:fs').readFileSync(clip);
      const dim = probeDims(clip);
      shotCfg.push({
      id: s.id, kind: 'still_kenburns', dur, video: name, videoW: dim.width, videoH: dim.height,
      narration: narration.trim(), narrationEn: narrationEn.trim(), narrationRuns: runsOf(narration.trim(), highlightWords, String(subColor)),
      karaoke, words, subIn,
      subSize: subSize, subColor: subColor, subStroke: subStroke, subStrokeColor: subStrokeColor, subBg,
    });
    } else {
      const img = `shot_${i}.png`;
      warnings.push(`镜头 ${s.id} 无缓存片段，用黑底占位（先出片一次再导出更佳）`);
      const cv = new Canvas(W, H);
      assets[img] = cv.toPNG();
      shotCfg.push({ id: s.id, kind: 'still_kenburns', dur, img, narration: narration.trim(), narrationEn: narrationEn.trim(), narrationRuns: runsOf(narration.trim(), highlightWords, String(subColor)), karaoke, words, subIn, subSize, subColor, subStroke, subStrokeColor, subBg, zoom0: 1, zoom1: 1.02 });
    }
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
      subtitle: { size: Math.round(0.06 * Math.min(W, H)), bottomNorm: 0.075, color: '#ffffff', bold: true, in: 'slideUp' },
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

  // 结构自检：所有片段必须能解析到素材
  const contentFile = result.files.find((f: any) => f.name.endsWith('draft_content.json'));
  if (contentFile) {
    const c = JSON.parse(contentFile.data.toString('utf8'));
    const ids = new Set<string>();
    for (const list of Object.values(c.materials ?? {})) {
      if (Array.isArray(list)) for (const m of list as any[]) if (m?.id) ids.add(m.id);
    }
    for (const tr of c.tracks ?? []) {
      for (const sg of tr.segments ?? []) {
        if (sg.material_id && !ids.has(sg.material_id)) {
          throw new Error(`草稿结构异常：片段引用了不存在的素材 ${sg.material_id}`);
        }
      }
    }
  }

  const zipRes = packZip(result, `${docId}-jianying.zip`);
  return { zip: zipRes.data, name: zipRes.name, stats: result.stats, warnings: [...warnings, ...(result.warn ?? [])] };
}
