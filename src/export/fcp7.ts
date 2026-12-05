/**
 * 文档 → FCP7 XML（Premiere / DaVinci Resolve 可导入）
 *
 * 与剪映导出同一套素材规则：talking/pip/broll 用原始素材段（入点/时长），
 * 卡片类用烧字缓存片段；不带字幕、转场、特效（按计划）。
 * 音频按 t_voice / t_music / t_sfx 分成轨道，`trimIn` 写进 in 点。
 */
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { probeDuration, probeMedia, resolveAssetPath, type MediaInfo } from './draft.js';
import { hasLook, resolveLook } from '../render/look.js';
import { bakeLookClip } from '../render/grade.js';
import { shotFingerprint } from '../render/fingerprint.js';
import { fitAspectProxy } from './fit.js';
import type { DocumentT } from '../schema/document.js';

const ROOT = resolve(import.meta.dirname, '../..');
const CACHE = join(ROOT, 'build/cache');
const MATERIAL_KINDS = new Set(['talking', 'pip', 'broll']);

type Material = { file: string; info: MediaInfo; inSec: number; fitted?: boolean };
type MaterialMiss = { reason: string };

function materialFor(doc: DocumentT, shot: any, W: number, H: number): Material | MaterialMiss {
  const p = shot.params ?? {};
  const srcs = [p.src, p.sourceAssetId ? doc.assets?.[p.sourceAssetId]?.url : null].filter(Boolean).map(String);
  const file = srcs.map((x) => resolveAssetPath(x)).find(Boolean) ?? null;
  if (!file) return { reason: '原始素材文件不存在' };
  let info = probeMedia(file, W, H);
  if (!info) return { reason: '无法读取原始素材信息' };
  if (p.loop === true) return { reason: '循环素材暂不导出 XML' };
  if (Math.abs(Number(p.speed ?? 1) - 1) > 1e-6) return { reason: '变速素材暂不导出 XML' };
  let target = file;
  let fitted = false;
  if (Math.abs(info.width / info.height - W / H) > 0.01) {
    const f = fitAspectProxy(file, W, H);
    if (!f) return { reason: `画幅比例不一致（${info.width}x${info.height}），适配代理失败` };
    target = f.file; info = f.info; fitted = true;
  }
  const inSec = Number(p.sourceInSec ?? p.startFromSec ?? 0) || 0;
  const durSec = shot.durationInFrames / doc.project.fps;
  if (inSec + durSec > info.durationSec + 0.05) return { reason: `素材时长不足（${(inSec + durSec).toFixed(2)}s > ${info.durationSec.toFixed(2)}s）` };
  return { file: target, info, inSec, ...(fitted ? { fitted: true } : {}) };
}

const esc = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function rateXml(fps: number): string {
  const tb = Math.max(1, Math.round(fps));
  const ntsc = Math.abs(fps - tb) > 0.001 ? 'TRUE' : 'FALSE';
  return `<rate><timebase>${tb}</timebase><ntsc>${ntsc}</ntsc></rate>`;
}

function pathUrl(file: string): string {
  // Premiere / Resolve 认 file://localhost/<abs>
  return pathToFileURL(resolve(file)).href.replace(/^file:\/\/\//, 'file://localhost/');
}

function fileXml(id: string, file: string, kind: 'video' | 'audio', fps: number, fileFrames: number, info?: MediaInfo): string {
  const media =
    kind === 'video'
      ? `<video><samplecharacteristics>${rateXml(fps)}<width>${info?.width ?? 1920}</width><height>${info?.height ?? 1080}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></video>`
      : `<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate><channelcount>1</channelcount></samplecharacteristics></audio>`;
  return `<file id="${id}"><name>${esc(basename(file))}</name><pathurl>${esc(pathUrl(file))}</pathurl>${rateXml(fps)}<duration>${fileFrames}</duration><media>${media}</media></file>`;
}

function clipItem(opts: {
  id: string;
  name: string;
  file: string;
  kind: 'video' | 'audio';
  projectFps: number;
  sourceFps: number;
  start: number;
  frames: number;
  inFrame: number;
  fileFrames: number;
  info?: MediaInfo;
}): string {
  const { id, name, file, kind, projectFps, sourceFps, start, frames, inFrame, fileFrames, info } = opts;
  const outFrame = Math.max(inFrame + 1, Math.min(fileFrames, inFrame + Math.max(1, Math.round((frames / projectFps) * sourceFps))));
  const end = start + frames;
  return `<clipitem id="${id}"><name>${esc(name)}</name><enabled>TRUE</enabled><duration>${fileFrames}</duration>${rateXml(sourceFps)}<start>${start}</start><end>${end}</end><in>${inFrame}</in><out>${outFrame}</out>${fileXml(`${id}-file`, file, kind, sourceFps, fileFrames, info)}<sourcetrack><mediatype>${kind === 'video' ? 'video' : 'audio'}</mediatype><trackindex>1</trackindex></sourcetrack></clipitem>`;
}

export type Fcp7Result = { xml: string; name: string; stats: any; warnings: string[] };

export function exportFcp7(docId: string, doc: DocumentT): Fcp7Result {
  const fps = doc.project.fps;
  const W = doc.project.width;
  const H = doc.project.height;
  const items = doc.items as any[];
  const shots = items.filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const warnings: string[] = [];
  const videoClips: string[] = [];
  let seq = 0;
  let materialShots = 0;
  let fallbackShots = 0;
  let skippedShots = 0;
  let cardClips = 0;
  const fittedWarned = new Set<string>();

  for (const s of shots) {
    let file: string | null = null;
    let info: MediaInfo | null = null;
    let inSec = 0;
    let fallback = false;
    if (MATERIAL_KINDS.has(String(s.kind))) {
      let materialReason = '';
      const m = materialFor(doc, s, W, H);
      if ('file' in m) {
        file = m.file;
        info = m.info;
        inSec = m.inSec;
        if (m.fitted && !fittedWarned.has(m.file)) { fittedWarned.add(m.file); warnings.push('源画幅与项目不一致：已生成项目画幅适配代理（cover 裁切，原片保留）'); }
        const look = resolveLook(doc, s);
        if (look && hasLook(look)) {
          try {
            const graded = bakeLookClip(file, { inSec, durSec: s.durationInFrames / fps, look });
            file = graded;
            inSec = 0;
            info = probeMedia(graded, W, H) ?? info;
            warnings.push(`镜头 ${s.id}：Look 已烘焙进 XML 素材段（Premiere/DaVinci 内不可再调参数）`);
          } catch (e: any) {
            materialReason = `Look 烘焙失败：${e?.message ?? e}`;
            file = null;
          }
        }
        if (file) {
          if (s.mask) warnings.push(`镜头 ${s.id}：蒙版不在 XML 导出中还原（仅渲染/预览生效）`);
          materialShots += 1;
        }
      } else materialReason = m.reason;
      if (!file) {
        const clip = join(CACHE, `${shotFingerprint(doc as any, s.id)}.mp4`);
        if (existsSync(clip)) {
          file = clip;
          info = probeMedia(clip, W, H);
          fallback = true;
          fallbackShots += 1;
          warnings.push(`镜头 ${s.id}：${materialReason || '原始素材不可用'}，回退烧字缓存片段`);
        } else {
          skippedShots += 1;
          warnings.push(`镜头 ${s.id}：${materialReason || '原始素材不可用'}，且无缓存片段，XML 中跳过`);
          continue;
        }
      }
    } else {
      const clip = join(CACHE, `${shotFingerprint(doc as any, s.id)}.mp4`);
      if (!existsSync(clip)) {
        skippedShots += 1;
        warnings.push(`镜头 ${s.id}：卡片类无缓存片段，XML 中跳过（先出片一次）`);
        continue;
      }
      file = clip;
      info = probeMedia(clip, W, H);
      cardClips += 1;
    }
    if (!file) continue;
    const sourceFps = info?.fps && info.fps > 1 ? info.fps : fps;
    const fileFrames = Math.max(1, Math.round((info?.durationSec ?? s.durationInFrames / fps) * sourceFps));
    const inFrame = Math.max(0, Math.min(Math.max(0, fileFrames - 1), Math.round(inSec * sourceFps)));
    videoClips.push(
      clipItem({
        id: `clipitem-${++seq}`,
        name: s.id,
        file,
        kind: 'video',
        projectFps: fps,
        sourceFps,
        start: s.from,
        frames: s.durationInFrames,
        inFrame,
        fileFrames,
        info: info ?? undefined,
      }),
    );
  }
  if (cardClips) warnings.push(`${cardClips} 个卡片类镜头以烧字缓存片段导出（XML 无法还原程序化版式）`);

  // ---- 音频：按轨道分组，in 点取 trimIn
  const audioItems = items.filter((i) => i.type === 'audio' && i.src).sort((a, b) => a.from - b.from);
  const byTrack = new Map<string, any[]>();
  for (const a of audioItems) {
    const arr = byTrack.get(a.track) ?? [];
    arr.push(a);
    byTrack.set(a.track, arr);
  }
  const trackOrder = ['t_voice', 't_music', 't_sfx'];
  const audioTracks: string[] = [];
  let audioClips = 0;
  for (const track of [...trackOrder.filter((t) => byTrack.has(t)), ...[...byTrack.keys()].filter((t) => !trackOrder.includes(t))]) {
    const clips: string[] = [];
    for (const a of byTrack.get(track)!) {
      const file = resolveAssetPath(String(a.src));
      if (!file) { warnings.push(`音频缺失：${a.src}`); continue; }
      const durSec = probeDuration(file);
      if (!durSec) { warnings.push(`音频时长未知：${a.src}`); continue; }
      const fileFrames = Math.max(1, Math.round(durSec * fps));
      const inSec = Number(a.trimIn ?? 0) || 0;
      const inFrame = Math.max(0, Math.min(Math.max(0, fileFrames - 1), Math.round(inSec * fps)));
      clips.push(
        clipItem({
          id: `clipitem-a-${++seq}`,
          name: a.id,
          file,
          kind: 'audio',
          projectFps: fps,
          sourceFps: fps,
          start: a.from,
          frames: a.durationInFrames,
          inFrame,
          fileFrames,
        }),
      );
      audioClips += 1;
    }
    if (clips.length) audioTracks.push(`<track>${clips.join('')}</track>`);
  }

  const totalFrames = Math.max(
    1,
    items.reduce((a, it) => Math.max(a, it.from + it.durationInFrames), 0),
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5">
  <sequence id="sequence-1">
    <name>${esc(doc.meta?.title || `MAICut ${docId}`)}</name>
    <duration>${totalFrames}</duration>
    ${rateXml(fps)}
    <timecode>${rateXml(fps)}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>
    <media>
      <video>
        <format><samplecharacteristics>${rateXml(fps)}<width>${W}</width><height>${H}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format>
        <track>${videoClips.join('')}</track>
      </video>
      <audio>
        <format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>
        ${audioTracks.join('\n        ')}
      </audio>
    </media>
  </sequence>
</xmeml>
`;

  return {
    xml,
    name: `${docId}-fcp7.xml`,
    stats: {
      shots: shots.length,
      videoClips: videoClips.length,
      audioClips,
      audioTracks: audioTracks.length,
      materialShots,
      fallbackShots,
      cardClips,
      skippedShots,
      durationFrames: totalFrames,
    },
    warnings,
  };
}
