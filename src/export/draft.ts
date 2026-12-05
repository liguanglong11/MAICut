/**
 * 文档 → 剪映草稿（zip）
 *
 * P2：素材类镜头（talking / pip / broll）导出**原始素材视频段**（不烧字），
 * 字幕走文本层；卡片类镜型仍用烧字缓存片段（架构限制，见 docs）。
 *
 * 素材段导出前检查：文件存在、时长覆盖、画幅比例一致、未循环/变速；
 * 不满足则回退缓存片段（可能烧字）并写入 warnings。
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { dataRoot } from '../assets/store.js';
import { shotFingerprint } from '../render/fingerprint.js';
import { fitAspectProxy } from './fit.js';
import { hasLook, resolveLook } from '../render/look.js';
import { bakeLookClip } from '../render/grade.js';
import type { DocumentT } from '../schema/document.js';

const require = createRequire(import.meta.url);
const { build, packZip } = require('./jianying/jianying.cjs');
const { Canvas } = require('./jianying/jy_png.cjs');

const ROOT = resolve(import.meta.dirname, '../..');
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
const PUBLIC = join(ROOT, 'remotion/public');
const CACHE = join(ROOT, 'build/cache');
const MATERIAL_KINDS = new Set(['talking', 'pip', 'broll']);

export type MediaInfo = { durationSec: number; width: number; height: number; fps?: number };
const mediaCache = new Map<string, MediaInfo | null>();

/** 文档内 src → 本地文件；素材服务相对路径同时查 data/assets 与 remotion/public */
export function resolveAssetPath(src?: string): string | null {
  const s = String(src ?? '').trim();
  if (!s || /^https?:/i.test(s)) return null;
  if (existsSync(s)) return s;
  const candidates = s.startsWith('assets/')
    ? [join(dataRoot(), s), join(PUBLIC, s)]
    : [join(PUBLIC, s), join(dataRoot(), 'assets', s)];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

/** ffprobe 时长/尺寸（找不到视频流返回 null） */
export function probeMedia(file: string, fallbackW: number, fallbackH: number): MediaInfo | null {
  if (mediaCache.has(file)) return mediaCache.get(file)!;
  let info: MediaInfo | null = null;
  try {
    const out = execFileSync(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
    const j = JSON.parse(out);
    const v = (j.streams ?? []).find((x: any) => x.codec_type === 'video');
    const dur = Number(j.format?.duration ?? v?.duration);
    if (v && Number.isFinite(dur) && dur > 0) {
      const [rn, rd] = String(v.avg_frame_rate ?? v.r_frame_rate ?? '').split('/').map(Number);
      const fps = Number.isFinite(rn) && Number.isFinite(rd) && rd > 0 && rn > 0 ? rn / rd : undefined;
      info = { durationSec: dur, width: Number(v.width) || fallbackW, height: Number(v.height) || fallbackH, ...(fps ? { fps } : {}) };
    }
  } catch {
    info = null;
  }
  mediaCache.set(file, info);
  return info;
}

/** 任意媒体（含纯音频）时长；fcp7 音频段需要 */
export function probeDuration(file: string): number | null {
  try {
    const out = execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
    const d = Number(String(out).trim());
    return Number.isFinite(d) && d > 0 ? d : null;
  } catch {
    return null;
  }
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
  const fittedWarned = new Set<string>();
  const shotCfg: any[] = [];
  const sourceNames = new Map<string, string>();
  const audioNames = new Map<string, string>();

  /** 同一原始文件只入包一次，避免多句引用同一原片/原声时重复占内存/zip */
  const sourceName = (file: string): string => {
    const hit = sourceNames.get(file);
    if (hit) return hit;
    const h = createHash('sha1').update(file).digest('hex').slice(0, 8);
    const name = `src_${h}_${basename(file).replace(/[^\w.-]/g, '_')}`;
    assets[name] = readFileSync(file);
    sourceNames.set(file, name);
    return name;
  };
  const audioName = (file: string, prefix = 'vo'): string => {
    const hit = audioNames.get(file);
    if (hit) return hit;
    const h = createHash('sha1').update(file).digest('hex').slice(0, 8);
    const name = `${prefix}_${h}_${basename(file).replace(/[^\w.-]/g, '_')}`;
    assets[name] = readFileSync(file);
    audioNames.set(file, name);
    return name;
  };

  shots.forEach((s, i) => {
    const dur = s.durationInFrames / fps;
    const p = s.params ?? {};
    let narration = '';
    let narrationEn = '';
    let subSize = 0;
    let subColor = '#ffffff';
    let subStroke = 0;
    let subStrokeColor = '#000000';
    let subBg: any = null;
    let highlightWords: string[] = [];
    let subIn: string | null = null;
    let subOut: string | null = null;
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
        if (c.outAnim && c.outAnim !== 'none') subOut = String(c.outAnim);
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
    const base = {
      id: s.id, kind: 'still_kenburns', dur,
      narration: narration.trim(), narrationEn: narrationEn.trim(), narrationRuns: runsOf(narration.trim(), highlightWords, String(subColor)),
      karaoke, words, subIn, subOut, subSize, subColor, subStroke, subStrokeColor: subStrokeColor, subBg,
    };

    const hasVoice = items.some(
      (a) => a.type === 'audio' && a.track === 't_voice' && a.from < s.from + s.durationInFrames && a.from + a.durationInFrames > s.from,
    );

    // ---- 1) 素材类镜头：优先原始视频段（不烧字）
    let materialReason = '';
    if (MATERIAL_KINDS.has(String(s.kind))) {
      const srcs = [p.src, p.sourceAssetId ? doc.assets?.[p.sourceAssetId]?.url : null].filter(Boolean).map(String);
      const file = srcs.map((x) => resolveAssetPath(x)).find(Boolean) ?? null;
      const inSec = Number(p.sourceInSec ?? p.startFromSec ?? 0) || 0;
      if (!file) materialReason = '原始素材文件不存在';
      else {
        let info = probeMedia(file, W, H);
        let useFile = file;
        if (!info) materialReason = '无法读取原始素材信息';
        else if (p.loop === true) materialReason = '循环素材暂不导出原始段';
        else if (Math.abs(Number(p.speed ?? 1) - 1) > 1e-6) materialReason = '变速素材暂不导出原始段';
        else if (Math.abs(info.width / info.height - W / H) > 0.01) {
          const fit = fitAspectProxy(file, W, H);
          if (!fit) materialReason = `画幅比例不一致（${info.width}x${info.height}），适配代理失败`;
          else { useFile = fit.file; info = fit.info; if (!fittedWarned.has(fit.file)) { fittedWarned.add(fit.file); warnings.push('源画幅与项目不一致：已生成项目画幅适配代理（cover 裁切，原片保留）'); } }
        }
        if (!materialReason && info && inSec + dur > info.durationSec + 0.05) materialReason = `素材时长不足（入点 ${inSec.toFixed(2)}s + 片段 ${dur.toFixed(2)}s > ${info.durationSec.toFixed(2)}s）`;
        if (!materialReason && info) {
          const look = resolveLook(doc, s);
          let outFile = useFile;
          let outIn = inSec;
          let outDur = info.durationSec;
          if (look && hasLook(look)) {
            try {
              outFile = bakeLookClip(file, { inSec, durSec: dur, look });
              outIn = 0;
              outDur = dur;
              warnings.push(`镜头 ${s.id}：Look 已烘焙进导出素材段（剪映里不可再调参数）`);
            } catch (e: any) {
              materialReason = `Look 烘焙失败：${e?.message ?? e}`;
            }
          }
          if (!materialReason) {
            if (s.mask) warnings.push(`镜头 ${s.id}：蒙版不在剪映导出中还原（仅渲染/预览生效）`);
            shotCfg.push({
              ...base,
              video: sourceName(outFile),
              videoW: info.width, videoH: info.height,
              videoInSec: outIn, sourceDurSec: outDur,
              volume: hasVoice ? 0 : 1, // 有配音轨时静音画面声，避免与 t_voice 双声
              materialVideo: true,
            });
            return;
          }
        }
      }
    }

    // ---- 2) 回退缓存片段（卡片类镜头默认走这里）
    const fp = shotFingerprint(doc as any, s.id);
    const clip = join(CACHE, `${fp}.mp4`);
    const name = `shot_${i}.mp4`;
    if (existsSync(clip)) {
      if (materialReason) warnings.push(`镜头 ${s.id}：${materialReason}，回退烧字缓存片段`);
      const dim = probeMedia(clip, W, H) ?? { durationSec: dur, width: W, height: H };
      assets[name] = readFileSync(clip);
      shotCfg.push({
        ...base,
        video: name, videoW: dim.width, videoH: dim.height,
        videoInSec: 0, sourceDurSec: dim.durationSec,
        volume: 1, materialVideo: false, fallbackMaterial: !!materialReason,
      });
    } else {
      const img = `shot_${i}.png`;
      if (!materialReason) warnings.push(`镜头 ${s.id} 无缓存片段，用黑底占位（先出片一次再导出更佳）`);
      else warnings.push(`镜头 ${s.id}：${materialReason}，且无缓存片段，用黑底占位`);
      const cv = new Canvas(W, H);
      assets[img] = cv.toPNG();
      shotCfg.push({ ...base, img, zoom0: 1, zoom1: 1.02, materialVideo: false, fallbackMaterial: !!materialReason });
    }
  });

  const voItems = items.filter((i) => i.type === 'audio' && i.track === 't_voice' && i.src).sort((a, b) => a.from - b.from);
  const voiceover: any[] = [];
  voItems.forEach((a, i) => {
    const file = resolveAssetPath(String(a.src));
    if (!file) { warnings.push(`配音缺失：${a.src}`); return; }
    const name = audioName(file);
    voiceover.push({
      file: name,
      fromSec: a.from / fps,
      dur: a.durationInFrames / fps,
      volume: a.volume ?? 1,
      inSec: Number(a.trimIn ?? 0) || 0,
    });
  });

  const music = items.find((i) => i.type === 'audio' && i.track === 't_music' && i.src);
  const audio: any = { voiceover };
  if (music) {
    const file = resolveAssetPath(String(music.src));
    if (file) { const name = audioName(file, 'bgm'); audio.bgm = name; audio.bgmVolume = music.volume ?? 0.15; }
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
  cfg.global.audio = audio;
  return { cfg, assets, warnings, shots: shotCfg };
}

export async function exportJianying(docId: string, doc: DocumentT): Promise<DraftResult> {
  const { cfg, assets, warnings } = buildCfg(doc);
  const result = await build(cfg, { assets, name: `MAICut ${docId}`, draftId: docId.toUpperCase().replace(/[^A-Z0-9]/g, '') || undefined });
  const materialShots = cfg.shots.filter((s: any) => s.materialVideo).length;
  const fallbackShots = cfg.shots.filter((s: any) => s.fallbackMaterial).length;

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
  return {
    zip: zipRes.data,
    name: zipRes.name,
    stats: { ...result.stats, materialShots, fallbackShots },
    warnings: [...warnings, ...(result.warn ?? [])],
  };
}
