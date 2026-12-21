/**
 * P1 口播视频导入：原片 → 抽音 → 整段 ASR → 断句 → talking 镜头 + 原声 + 字幕
 *
 * 关键取舍：
 *   - 画面用 `talking` composite（src 指向原片），逐句 startFromSec = 句起点；
 *   - 原声用一条内容寻址 wav + 每句一个 audio item（trimIn = 句起点），
 *     剪辑删句时音频随镜头一起裁剪，且不必为每句切一个文件；
 *   - ASR 失败时原片已入库（可原文件重试），但不创建文档，避免半成品。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { putAssetFromFile } from '../assets/store.js';
import { ASR_MODEL, toPcm, transcribeLong, type AsrSentence } from '../asr/realtime.js';
import { splitSentences, relativeWords } from './sentences.js';
import type { Sentence, Word } from './types.js';
import { validateDocument, type DocumentT } from '../schema/document.js';
import { preserveFullDuration } from './timeline-preserve.js';
import { buildSilentVideoDocument } from './silent-video.js';
import { detectShotBoundaries } from '../analysis/shots.js';
import { createDoc, renameDoc, type Entry } from '../server/store.js';
import { enhanceAudioFile, enhanceVideo } from '../media/enhance.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';

function attachStructureShots(doc: any, file: string, durationSec: number, warnings: string[]): void {
  if (process.env.MAICUT_INGEST_SHOT_ANALYSIS !== '1') return;
  try {
    doc.structure = { ...(doc.structure ?? {}), shots: detectShotBoundaries(file, durationSec) };
  } catch (e: any) {
    warnings.push(`镜头结构分析失败：${String(e?.message ?? e).slice(0, 160)}`);
  }
}

export type VideoProbe = {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  /** 手机竖拍旋转角（渲染端按此转正） */
  rotation: 0 | 90 | 180 | 270;
  hasAudio: boolean;
  /** 视频编码（h264 才能直接给 Chromium/Remotion 播） */
  codec?: string;
};

/** ffprobe：时长 / 显示分辨率（已按旋转修正）/ 帧率 / 音轨 */
export function probeVideo(file: string): VideoProbe {
  let info: any;
  try {
    info = JSON.parse(
      execFileSync(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
      }),
    );
  } catch (e: any) {
    throw Object.assign(new Error(`无法读取视频信息：${e?.message ?? e}`), { code: 'PROBE_FAILED', http: 400 });
  }
  const video = (info.streams ?? []).find((s: any) => s.codec_type === 'video');
  if (!video) throw Object.assign(new Error('文件里没有视频流'), { code: 'NOT_VIDEO', http: 400 });

  const duration = Number(info.format?.duration ?? video.duration ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw Object.assign(new Error('读不到视频时长（文件可能损坏）'), { code: 'PROBE_FAILED', http: 400 });
  }

  const rawRot = Number(video.side_data_list?.find((sd: any) => sd.rotation != null)?.rotation ?? video.tags?.rotate ?? 0);
  const rotation = (((Math.round(rawRot / 90) * 90) % 360) + 360) % 360;
  const rot = ([0, 90, 180, 270].includes(rotation) ? rotation : 0) as 0 | 90 | 180 | 270;
  const swap = rot === 90 || rot === 270;

  const rate = String(video.avg_frame_rate ?? video.r_frame_rate ?? '30/1');
  const [num, den] = rate.split('/').map(Number);
  const fps = Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0 ? num / den : 30;

  return {
    durationSec: +duration.toFixed(3),
    width: swap ? Number(video.height) : Number(video.width),
    height: swap ? Number(video.width) : Number(video.height),
    fps: +fps.toFixed(3),
    rotation: rot,
    hasAudio: (info.streams ?? []).some((s: any) => s.codec_type === 'audio'),
    codec: String(video.codec_name ?? ''),
  };
}

/** 抽音：ASR 用 16k 单声道 PCM；原声用 48k 单声道 wav */
export function extractAudio(input: string, out: string, profile: 'asr' | 'vo'): string {
  const args =
    profile === 'asr'
      ? ['-v', 'error', '-i', input, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', out]
      : ['-v', 'error', '-i', input, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', out];
  execFileSync(FFMPEG, ['-y', ...args], { maxBuffer: 16 * 1024 * 1024 });
  return out;
}

/** 非 Chromium 友好编码/容器 → H.264 MP4 代理（手机 HEVC .mov 常见） */
export function transcodeForRender(input: string, out: string): string {
  execFileSync(
    FFMPEG,
    [
      '-y', '-v', 'error', '-i', input,
      '-map', '0:v:0', '-map', '0:a?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out,
    ],
    { maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 },
  );
  return out;
}

export type BuildVideoDocOptions = {
  /** 原片资产（assets 键）与文档内 src */
  assetId: string;
  assetSrc: string;
  assetHash: string;
  /** 原声 wav 资产 */
  voAssetId: string;
  voSrc: string;
  voHash: string;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
  aspect?: '9:16' | '16:9';
  title?: string;
  language?: string;
  asrModel?: string;
  /** P10 数字人元数据 */
  avatarId?: string;
  voiceId?: string;
  consentId?: string;
  enhancedBy?: string;
  mime?: string;
  sizeBytes?: number;
  rotation?: 0 | 90 | 180 | 270;
  maxChars?: number;
  /** 词间停顿 ≥ 该秒数即断句 */
  silenceSec?: number;
  /** P8 预处理标记（分别写视频/音频 asset provenance） */
  videoEnhancements?: string[];
  audioEnhancements?: string[];
};

/** 纯词序列 → 句子（ASR 没给句级锚点时的兜底） */
export function sentencesFromWords(words: Word[], opts: BuildVideoDocOptions): Sentence[] {
  return splitSentences(words, { maxChars: opts.maxChars ?? 24, maxGap: opts.silenceSec ?? 0.35 });
}

/**
 * ASR 句组 → 句子：先保留 ASR 的句界（begin/end），再在句内按强标点/长度细分。
 * 句界来自 ASR 的 sentence.begin_time/end_time，比词间 gap 可靠（停顿会被词时间压缩）。
 */
export function sentencesFromAsr(groups: AsrSentence[], opts: BuildVideoDocOptions): Sentence[] {
  const out: Sentence[] = [];
  for (const g of groups) {
    if (!g.words.length) continue;
    const parts = splitSentences(g.words, { maxChars: opts.maxChars ?? 24, maxGap: opts.silenceSec ?? 0.35 });
    if (!parts.length) continue;
    // 首句带 ASR 句首（可能略早于首词，含起音）；末句带到 ASR 句尾
    parts[0] = { ...parts[0], from: Math.min(parts[0].from, g.from) };
    parts[parts.length - 1] = { ...parts[parts.length - 1], to: Math.max(parts[parts.length - 1].to, g.to) };
    out.push(...parts);
  }
  return out;
}

/**
 * 句子 → 文档（纯函数，不碰文件系统，便于测试）。
 * 一句一镜；原声 audio item 的 trimIn = 句起点，与 talking 画面同源同时间。
 */
export function assembleVideoDocument(sentences: Sentence[], opts: BuildVideoDocOptions): DocumentT {
  if (!sentences.length) throw Object.assign(new Error('没有识别到可用语音'), { code: 'NO_SPEECH', http: 422 });

  const fps = opts.fps ?? 30;
  const aspect = opts.aspect ?? (opts.height > opts.width ? '9:16' : '16:9');
  const width = aspect === '9:16' ? 1080 : 1920;
  const height = aspect === '9:16' ? 1920 : 1080;

  const videoItems: any[] = [];
  const audioItems: any[] = [];
  const captionItems: any[] = [];
  let cursor = 0;
  const maxStart = Math.max(0, opts.durationSec - 0.05);

  sentences.forEach((s, i) => {
    const from = Math.min(Math.max(0, s.from), maxStart);
    const to = Math.min(Math.max(from + 0.05, s.to), Math.max(opts.durationSec, from + 0.05));
    const durSec = Math.max(0.05, to - from);
    const durFrames = Math.max(1, Math.round(durSec * fps));
    const localSec = +(durFrames / fps).toFixed(3);
    const start = +from.toFixed(3);

    videoItems.push({
      id: `s${i + 1}`,
      type: 'composite',
      track: 't_video',
      from: cursor,
      durationInFrames: durFrames,
      kind: 'talking',
      params: { src: opts.assetSrc, sourceAssetId: opts.assetId, sourceInSec: start, fit: 'cover', dim: 0.12, startFromSec: start },
      reason: `第 ${i + 1} 句（${durSec.toFixed(2)}s）`,
    });

    // 原声：同一条 wav，按句起点裁剪；删句时音频随镜头一起变短
    audioItems.push({
      id: `vo${i + 1}`,
      type: 'audio',
      track: 't_voice',
      from: cursor,
      durationInFrames: durFrames,
      trimIn: start,
      assetId: opts.voAssetId,
      src: opts.voSrc,
      volume: 1,
    });

    const conf = s.words.map((w: any) => w.confidence).filter((x: any) => Number.isFinite(x)) as number[];
    captionItems.push({
      id: `c${i + 1}`,
      type: 'caption',
      track: 't_sub',
      from: cursor,
      durationInFrames: durFrames,
      cues: [
        {
          from: 0,
          to: localSec,
          text: s.text,
          words: relativeWords(s),
          ...(conf.length ? { confidence: +(conf.reduce((a, b) => a + b, 0) / conf.length).toFixed(3) } : {}),
          speaker: '0',
        },
      ],
    });
    cursor += durFrames;
  });

  const createdAt = new Date().toISOString();
  return {
    version: '1.0',
    ...(opts.title ? { meta: { title: opts.title.slice(0, 80), createdAt } } : { meta: { createdAt } }),
    source: {
      type: opts.consentId ? 'avatar' : 'talking',
      refId: opts.assetId,
      assetId: opts.assetId,
      durationSec: opts.durationSec,
      language: opts.language ?? 'zh',
      asrModel: opts.asrModel ?? ASR_MODEL,
      ...(opts.avatarId ? { avatarId: opts.avatarId } : {}),
      ...(opts.voiceId ? { voiceId: opts.voiceId } : {}),
      ...(opts.consentId ? { consentId: opts.consentId } : {}),
    },
    project: { aspect, width, height, fps, background: '#000000', colorSpace: 'bt709' },
    tracks: [
      { id: 't_video', type: 'video', z: 10, hidden: false, muted: false },
      { id: 't_voice', type: 'audio', z: 0, hidden: false, muted: false },
      { id: 't_sub', type: 'caption', z: 40, hidden: false, muted: false },
    ],
    assets: {
      [opts.assetId]: {
        id: opts.assetId,
        hash: opts.assetHash,
        type: 'video',
        durationSec: opts.durationSec,
        width: opts.width,
        height: opts.height,
        fps,
        orientation: opts.height > opts.width ? 'portrait' : opts.width > opts.height ? 'landscape' : 'square',
        url: opts.assetSrc,
        hasAudio: true,
        ...(opts.rotation != null ? { rotation: opts.rotation } : {}),
        ...(opts.mime ? { mime: opts.mime } : {}),
        ...(opts.sizeBytes != null ? { sizeBytes: opts.sizeBytes } : {}),
        provenance: {
          source: opts.consentId ? 'avatar' : 'upload',
          aiGenerated: !!opts.enhancedBy,
          ...(opts.enhancedBy ? { model: opts.enhancedBy, enhancedBy: opts.enhancedBy } : {}),
          ...(opts.consentId ? { consentId: opts.consentId } : {}),
          ...(opts.avatarId ? { avatarId: opts.avatarId } : {}),
          ...(opts.videoEnhancements?.length ? { enhancements: opts.videoEnhancements } : {}),
        },
      },
      [opts.voAssetId]: {
        id: opts.voAssetId,
        hash: opts.voHash,
        type: 'audio',
        durationSec: opts.durationSec,
        url: opts.voSrc,
        mime: 'audio/wav',
        provenance: { source: 'upload', aiGenerated: false, ...(opts.audioEnhancements?.length ? { enhancements: opts.audioEnhancements } : {}) },
      },
    },
    items: [...videoItems, ...audioItems, ...captionItems] as any,
  };
}

/** 词级时间入口（测试/无句级锚点时） */
export function buildVideoDocument(words: Word[], opts: BuildVideoDocOptions): DocumentT {
  return assembleVideoDocument(sentencesFromWords(words, opts), opts);
}

/** ASR 句组入口（正式导入路径） */
export function buildVideoDocumentFromAsr(groups: AsrSentence[], opts: BuildVideoDocOptions): DocumentT {
  return assembleVideoDocument(sentencesFromAsr(groups, opts), opts);
}

export type TranscribePcmFn = (pcm: Buffer) => Promise<AsrSentence[]>;

export type IngestVideoInput = {
  /** 已落盘的临时原片 */
  file: string;
  filename?: string;
  mime?: string;
  title?: string;
  aspect?: '9:16' | '16:9';
  maxChars?: number;
  silenceSec?: number;
  /** 已经入库的原片（P10 生成的视频）：跳过再次 copy，直接引用 */
  preUploaded?: { assetId: string; assetSrc: string; hash: string; sizeBytes?: number };
  avatarId?: string;
  voiceId?: string;
  consentId?: string;
  /** 生成厂商（写 provenance.enhancedBy） */
  enhancedBy?: string;
  /** P8 预处理：音频降噪/响度、视频防抖（默认关） */
  enhance?: { audio?: boolean; stabilize?: boolean; denoise?: boolean; sharpen?: boolean; gate?: boolean; deesser?: boolean };
};

export type IngestVideoResult = {
  entry: Entry;
  sentences: number;
  probe: VideoProbe;
  stats: { asrMs: number; totalMs: number; chars: number };
  warnings: string[];
  enhancements: string[];
};

export type IngestDeps = {
  probe?: (file: string) => VideoProbe;
  extractPcm?: (file: string) => Buffer;
  extractVo?: (file: string, out: string) => string;
  transcribe?: TranscribePcmFn;
  enhanceAudio?: (input: string, out: string) => string;
  stabilize?: (input: string, out: string) => string;
  enhanceVideo?: (input: string, out: string, opts?: any) => string;
};

const VIDEO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
};

function err(msg: string, code: string, http = 400, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(msg), { code, http, ...extra });
}

/** 上传原片 → 抽音 → 整段 ASR → 断句 → 建文档 */
export async function ingestVideo(input: IngestVideoInput, deps: IngestDeps = {}): Promise<IngestVideoResult> {
  const t0 = Date.now();
  const probe = (deps.probe ?? probeVideo)(input.file);

  const ext = (extname(input.filename ?? input.file).toLowerCase() || '.mp4') as string;
  const mime = input.mime ?? VIDEO_MIME[ext] ?? 'video/mp4';
  if (!VIDEO_MIME[ext] && !mime.startsWith('video/')) {
    throw err(`不支持的视频格式：${ext || mime}`, 'UNSUPPORTED_TYPE', 415);
  }
  if (!probe.hasAudio && process.env.MAICUT_INGEST_SILENT_FALLBACK !== '1') throw err('视频没有音轨，口播导入需要原声', 'NO_AUDIO', 422);

  const tmp = mkdtempSync(join(tmpdir(), 'maicut-ingest-'));
  const asrMs0 = Date.now();
  try {
    // 先落库：ASR 失败也能用同一文件/资产重试，不产生半成品文档。
    // P10 生成视频已入库时直接用 preUploaded，避免大文件二次复制。
    const original = input.preUploaded
      ? { src: input.preUploaded.assetSrc, hash: input.preUploaded.hash, sizeBytes: input.preUploaded.sizeBytes ?? 0 }
      : putAssetFromFile(input.file, 'upload', ext.replace(/^\./, ''));
    const srcAssetId = input.preUploaded?.assetId ?? `src_${original.hash}`;
    // Chromium 只能直接播 H.264/常见容器；其余先转 H.264 MP4 代理
    let upload = { ...original, src: original.src };
    if (!input.preUploaded && probe.codec && (probe.codec !== 'h264' || !['.mp4', '.m4v'].includes(ext))) {
      const proxyPath = transcodeForRender(input.file, join(tmp, 'proxy.mp4'));
      upload = putAssetFromFile(proxyPath, 'upload', 'mp4');
    }
    let assetId = input.preUploaded?.assetId ?? `src_${upload.hash}`;
    let assetSrc = upload.src;
    const warnings: string[] = [];
    const enhancements: string[] = [];
    const vEnh = input.enhance;
    if (vEnh && (vEnh.stabilize || vEnh.denoise || vEnh.sharpen)) {
      try {
        const outFile = join(tmp, 'enhanced.mp4');
        const fn = deps.enhanceVideo ?? ((f: string, o: string, opts: any) => enhanceVideo(f, o, opts));
        const enhanced = fn(input.file, outFile, { stabilize: !!vEnh.stabilize, denoise: !!vEnh.denoise, sharpen: !!vEnh.sharpen });
        upload = putAssetFromFile(enhanced, 'upload', 'mp4');
        assetId = `src_${upload.hash}`;
        assetSrc = upload.src;
        if (vEnh.stabilize) enhancements.push('video:vidstab');
        if (vEnh.denoise) enhancements.push('video:hqdn3d');
        if (vEnh.sharpen) enhancements.push('video:unsharp');
      } catch (e: any) {
        warnings.push(`视频增强失败，保留原片：${String(e?.message ?? e).slice(0, 160)}`);
      }
    }

    // P8：音频增强后同时用于 ASR 与原声资产
    let voPath: string | null = null;
    let asrInput = input.file;
    if (input.enhance?.audio) {
      try {
        const raw = (deps.extractVo ?? ((f, out) => extractAudio(f, out, 'vo')))(input.file, join(tmp, 'vo-raw.wav'));
        voPath = (deps.enhanceAudio ?? ((f, o) => enhanceAudioFile(f, o, { denoise: true, loudnorm: true, gate: !!input.enhance?.gate, deesser: !!input.enhance?.deesser })))(raw, join(tmp, 'vo-enh.wav'));
        asrInput = voPath;
        enhancements.push('audio:afftdn+loudnorm' + (input.enhance?.gate ? '+agate' : '') + (input.enhance?.deesser ? '+deesser' : ''));
      } catch (e: any) {
        warnings.push(`音质增强失败，使用原声：${String(e?.message ?? e).slice(0, 160)}`);
      }
    }
    let groups: AsrSentence[] = [];
    if (probe.hasAudio) {
      const pcm = (deps.extractPcm ?? toPcm)(asrInput);
      try {
        groups = await (deps.transcribe ?? ((p) => transcribeLong(p, { language: 'zh' })))(pcm);
      } catch (e: any) {
        throw err(`ASR 失败：${e?.message ?? e}（原片已保留，可重试）`, 'ASR_FAILED', 422, {
          original: { assetId: srcAssetId, src: original.src },
        });
      }
    } else {
      warnings.push('NO_AUDIO_STREAM');
    }
    const asrMs = Date.now() - asrMs0;
    if (!groups.length) {
      if (process.env.MAICUT_INGEST_SILENT_FALLBACK === '1') {
        const silent = buildSilentVideoDocument({
          assetId, assetSrc, assetHash: upload.hash,
          durationSec: probe.durationSec, width: probe.width, height: probe.height,
          fps: probe.fps, aspect: input.aspect, title: input.title ?? input.filename,
          sizeBytes: original.sizeBytes, mime,
        });
        attachStructureShots(silent, input.file, probe.durationSec, warnings);
        validateDocument(silent);
        const silentEntry = createDoc(silent);
        if (input.title) renameDoc(silentEntry.id, input.title);
        return {
          entry: silentEntry, sentences: 0, probe,
          stats: { asrMs, totalMs: Date.now() - t0, chars: 0 },
          warnings: [...warnings, 'NO_SPEECH_SILENT_FALLBACK'], enhancements,
        };
      }
      throw err('没有识别到语音（视频可能没人说话或音量过低）', 'NO_SPEECH', 422, { original: { assetId: srcAssetId, src: original.src } });
    }

    if (!voPath) voPath = (deps.extractVo ?? ((f, out) => extractAudio(f, out, 'vo')))(input.file, join(tmp, 'vo.wav'));
    const vo = putAssetFromFile(voPath, 'vo', 'wav');
    const voAssetId = `vo_${vo.hash}`;
    const title = (input.title ?? '').trim() || (input.filename ?? '').replace(/\.[^.]+$/, '').trim() || undefined;

    let doc: any = buildVideoDocumentFromAsr(groups, {
      assetId,
      assetSrc,
      assetHash: upload.hash,
      voAssetId,
      voSrc: vo.src,
      voHash: vo.hash,
      durationSec: probe.durationSec,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      aspect: input.aspect,
      title,
      mime,
      sizeBytes: original.sizeBytes,
      rotation: probe.rotation,
      ...(input.avatarId ? { avatarId: input.avatarId } : {}),
      ...(input.voiceId ? { voiceId: input.voiceId } : {}),
      ...(input.consentId ? { consentId: input.consentId } : {}),
      ...(input.enhancedBy ? { enhancedBy: input.enhancedBy } : {}),
      ...(enhancements.filter((x) => x.startsWith('video:')).length ? { videoEnhancements: enhancements.filter((x) => x.startsWith('video:')) } : {}),
      ...(enhancements.filter((x) => x.startsWith('audio:')).length ? { audioEnhancements: enhancements.filter((x) => x.startsWith('audio:')) } : {}),
      maxChars: input.maxChars,
      silenceSec: input.silenceSec,
    });
    if (process.env.MAICUT_INGEST_TAIL_FIX === '1') { doc = preserveFullDuration(doc); }
    attachStructureShots(doc, input.file, probe.durationSec, warnings);
    validateDocument(doc);

    const entry = createDoc(doc);
    if (title) renameDoc(entry.id, title);
    return {
      entry,
      sentences: doc.items.filter((i: any) => i.type === 'caption').length,
      probe,
      stats: {
        asrMs,
        totalMs: Date.now() - t0,
        chars: groups.reduce((a, g) => a + g.words.reduce((b, w) => b + w.w.length, 0), 0),
      },
      warnings,
      enhancements,
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
