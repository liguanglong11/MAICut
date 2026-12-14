/**
 * 新建项目：文案 → 逐句配音 → 规则排镜 → 文档
 *
 * 一步完成「选画幅 → 输入文案 → 生成初稿」。
 * TTS 可注入（测试用 stub），默认走 qwen3-tts-flash。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { createDoc, type Entry } from '../server/store.js';
import { planDocument } from '../plan/director.js';
import { detectSpeakers, speakerStats } from '../plan/dialogue.js';
import { initVision, mouthActivity, pickSpeaker } from '../media/vision.js';
import { synthesize, type TtsOptions } from '../tts/qwen.js';
import { putAsset, putAssetFromFile } from '../assets/store.js';
import { readdirSync } from 'node:fs';
import { dataRoot } from '../assets/store.js';
import { loadCatalog } from '../assets/catalog.js';
import { matchAsset, filterByMinDuration } from '../assets/match.js';
import { expandText } from '../assets/synonyms.js';
import { alignWords } from '../asr/realtime.js';
import { buildEmbeddings, semanticMatch, type EmbeddingCache } from '../assets/semantic.js';
import { embed } from '../assets/embed.js';
import { writeFileSync } from 'node:fs';
import { validateDocument } from '../schema/document.js';
import { resolveAssetPath } from '../export/draft.js';
import { planAvatarLipSync } from '../avatar/plan.js';
import { imageToMotion, imageToStaticVideo, type MotionResult } from '../ai/image-to-video.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const EMBED_CACHE = join(ROOT, 'build/broll-embedding.json');
/** 弱词面兜底下限：低于 3 分宁可不插 B-roll，避免“手/白纸”这类泛素材。 */
const BROLL_WEAK_MIN = Math.max(1, Number(process.env.MAICUT_BROLL_WEAK_MIN ?? 3));

export type NewProjectInput = {
  aspect: '9:16' | '16:9';
  script: string;
  voice?: string;
  fps?: number;
  /** cards=规则卡片（默认）；talking=全屏口播；pip=画中画口播；avatar=数字人选择性口型 */
  style?: 'cards' | 'talking' | 'pip' | 'avatar';
  /** avatar 模板：人像视频路径（assets/ 相对或本地绝对路径） */
  avatarSrc?: string;
  avatarConsentId?: string;
  avatarProvider?: string;
  /** 片头/片尾口型总时长上限 */
  avatarMaxSec?: number;
  /** 口播版式里按句插 B-roll（语义匹配） */
  broll?: boolean;
  /** 每 N 句尝试插一条（默认 2） */
  brollInterval?: number;
  /** 句子短于该秒数不插（默认 1.0） */
  brollMinSec?: number;
  /** 全片 B-roll 占比上限（默认 0.4） */
  brollMaxRatio?: number;
  /** 按剧本识别说话人并绑定机位（默认开，仅口播版式） */
  speakerDetect?: boolean;
  /** 视觉说话人检测（慢；需要 vendor/face 依赖） */
  visualSpeaker?: boolean;
  /** J-cut：每句旁白提前进入的秒数（默认 0） */
  jcutSec?: number;
  /** 用实时 ASR 给每句打逐词时间戳（默认开，稍慢） */
  alignWords?: boolean;
};

export type TtsFn = (text: string, outFile: string, opts: TtsOptions) => Promise<{ file: string; durationSec: number; chars: number }>;

const splitScript = (text: string): string[] => {
  const clean = text.replace(/\s+/g, '');
  const out: string[] = [];
  let buf = '';
  let depth = 0; // 引号/括号内不切句
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if ('「“『（('.includes(c)) depth += 1;
    else if ('」”』）)'.includes(c)) depth = Math.max(0, depth - 1);
    buf += c;
    if (depth === 0 && '。！？；!?;'.includes(c)) {
      out.push(buf);
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf);
  return out.filter(Boolean).map((s) => s.trim()).filter(Boolean);
};

export type BrollMatchFn = (text: string, index: number, durationSec?: number) => Promise<{ src: string; score: number; durationSec?: number; reason?: string } | null>;
export type AlignFn = (file: string) => Promise<Array<{ w: string; from: number; to: number }>>;

export async function createProject(input: NewProjectInput, deps: { tts?: TtsFn; matchBroll?: BrollMatchFn; align?: AlignFn; motion?: (imageFile: string) => Promise<MotionResult> } = {}): Promise<{ entry: Entry; sentences: string[]; warnings: string[] }> {
  const script = String(input.script ?? '').trim();
  if (!script) throw new Error('文案不能为空');
  // 文案长度上限：每句都要真调 TTS（按字符计费+串行），别让一个超大 script 打爆额度/内存。
  // 默认 20000 字（约 50 分钟口播），MAICUT_MAX_SCRIPT_CHARS 可调；<=0 不限。
  const maxChars = Number(process.env.MAICUT_MAX_SCRIPT_CHARS ?? 20000);
  if (Number.isFinite(maxChars) && maxChars > 0 && script.length > maxChars) {
    throw Object.assign(new Error(`文案过长（${script.length} 字），上限 ${maxChars} 字`), { http: 413, code: 'SCRIPT_TOO_LONG' });
  }
  const texts = splitScript(script);
  if (!texts.length) throw new Error('没有可用的句子');

  const aspect = input.aspect === '16:9' ? '16:9' : '9:16';
  const fps = input.fps ?? 30;
  const width = aspect === '16:9' ? 1920 : 1080;
  const height = aspect === '16:9' ? 1080 : 1920;
  const voice = input.voice ?? 'Cherry';
  const tts = deps.tts ?? (async (t, f, o) => synthesize(t, f, o));

  const warnings: string[] = [];
  const tmpDir = join('build', `vo-${Date.now()}`);
  mkdirSync(tmpDir, { recursive: true });
  const clips: Array<{ src: string; durationSec: number; words?: Array<{ w: string; from: number; to: number }> }> = [];

  try {
    for (let i = 0; i < texts.length; i++) {
      const out = join(tmpDir, `s${String(i + 1).padStart(2, '0')}.wav`);
      const r = await tts(texts[i], out, { voice });
      const put = putAsset(readFileSync(out), 'vo', 'wav');
      let words: Array<{ w: string; from: number; to: number }> | undefined;
      // 测试注入 stub TTS 时默认不对齐（避免测试访问外网）
      if (input.alignWords !== false && (deps.align || !deps.tts)) {
        try {
          const al = await (deps.align ?? alignWords)(out);
          if (al.length) words = al;
        } catch (e: any) {
          console.warn(`[align] 第 ${i + 1} 句对齐失败，回退整句时间：${e?.message ?? e}`);
        }
      }
      clips.push({ src: put.src, durationSec: r.durationSec, words });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  let t = 0;
  const sentences = texts.map((text, i) => {
    const from = +t.toFixed(3);
    const to = +(t + clips[i].durationSec).toFixed(3);
    t = to;
    const w = clips[i].words;
    // ASR 词时间是相对句首的；句子 words 需要绝对时间（后续 relativeWords 会再减句首）
    const abs = w && w.length ? w.map((x) => ({ w: x.w, from: +(x.from + from).toFixed(3), to: +(x.to + from).toFixed(3) })) : null;
    return { text, from, to, words: abs ?? [{ w: text, from, to }] };
  });

  const style = input.style ?? 'cards';
  let d: any;
  if (style === 'cards') {
    d = planDocument(sentences as any, { fps, width, height, aspect }).doc;
  } else if (style === 'avatar') {
    const raw = String(input.avatarSrc ?? '').trim();
    if (!raw) throw new Error('数字人模板需要人像图片/视频路径（avatarSrc）');
    if (!String(input.avatarConsentId ?? '').trim()) throw new Error('数字人模板需要授权 consentId');
    let avatarSrc = raw;
    let avatarFile = resolveAssetPath(raw);
    if (!avatarFile) throw new Error(`人像文件不存在（仅支持本地 assets/绝对路径）：${raw}`);
    if (avatarFile && !/^assets\//.test(raw)) {
      // 本地绝对路径 → 复制进 assets/avatar，文档只引用 assets 相对路径
      const buf = readFileSync(avatarFile);
      const put = putAsset(buf, 'avatar', 'mp4');
      avatarSrc = put.src;
      avatarFile = resolveAssetPath(avatarSrc)!;
    }
    let durSec = avatarFile ? Math.max(0, Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', avatarFile], { encoding: 'utf8' }).trim()) || 0) : 0;
    let motionMeta: { model: string; aiGenerated: boolean; costUsd?: number; cached?: boolean } | null = null;
    // 图片人像：先图生视频“动起来”，失败回退静态底片（仍可变口型）
    if (avatarFile && /\.(jpe?g|png|webp|bmp)$/i.test(avatarFile)) {
      try {
        const m = await (deps.motion ?? imageToMotion)(avatarFile);
        const put = putAsset(readFileSync(m.file), 'avatar', 'mp4');
        avatarSrc = put.src;
        avatarFile = resolveAssetPath(avatarSrc)!;
        durSec = m.durationSec;
        motionMeta = { model: m.model, aiGenerated: true, costUsd: m.costUsd, cached: m.cached };
        warnings.push(`图片已生成动态底片（${m.model}，${m.cached ? '缓存' : `$${m.costUsd}`}）`);
      } catch (e: any) {
        mkdirSync(tmpDir, { recursive: true });
        const tmp = join(tmpDir, 'portrait.mp4');
        imageToStaticVideo(avatarFile, tmp, 5, width, height);
        const put = putAsset(readFileSync(tmp), 'avatar', 'mp4');
        avatarSrc = put.src;
        avatarFile = resolveAssetPath(avatarSrc)!;
        durSec = 5;
        motionMeta = { model: 'ffmpeg-static', aiGenerated: false };
        warnings.push(`图生视频不可用（${String(e?.message ?? e).slice(0, 120)}），已回退静态人像底片；口型仍可用`);
      }
    }
    // 底片短于整片时循环到全片时长，镜头间用 startFromSec 连续复用同一段运动
    const totalSec = sentences.length ? sentences[sentences.length - 1].to : 0;
    if (avatarFile && durSec > 0 && totalSec > durSec + 0.05 && totalSec <= 600) {
      mkdirSync(tmpDir, { recursive: true });
      const loopFile = join(tmpDir, 'avatar-loop.mp4');
      const still = /\.(jpe?g|png|webp|bmp)$/i.test(avatarFile);
      const inputArgs = still ? ['-loop', '1', '-i', avatarFile] : ['-stream_loop', '-1', '-i', avatarFile];
      execFileSync(FFMPEG, ['-y', '-v', 'error', ...inputArgs, '-t', String(totalSec), '-an', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', loopFile], { maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 });
      const put = putAsset(readFileSync(loopFile), 'avatar', 'mp4');
      avatarSrc = put.src;
      avatarFile = resolveAssetPath(avatarSrc);
      durSec = totalSec;
      warnings.push(`动态底片循环到 ${totalSec.toFixed(1)}s，镜头间复用同一段运动`);
    }
    const items: any[] = [];
    const caps: any[] = [];
    let from = 0;
    let motionCursor = 0;
    for (let i = 0; i < sentences.length; i++) {
      const s = sentences[i];
      const dur = Math.max(1, Math.round((s.to - s.from) * fps));
      const shotSec = dur / fps;
      let start = motionCursor;
      if (start + shotSec > durSec + 0.2) start = 0;
      motionCursor = start + shotSec;
      items.push({
        id: `s${i + 1}`, type: 'composite', track: 't_video', from, durationInFrames: dur, kind: 'talking',
        params: { src: avatarSrc, fit: 'cover', dim: 0.12, startFromSec: +start.toFixed(3), clipDurSec: +durSec.toFixed(3), lipSync: false, avatarAssetId: 'avatar_src' },
      });
      caps.push({ id: `cap${i + 1}`, type: 'caption', track: 't_sub', from, durationInFrames: dur, cues: [{ from: 0, to: +(dur / fps).toFixed(3), text: s.text }] });
      from += dur;
    }
    d = {
      version: '1.0',
      source: { type: 'script' },
      project: {
        aspect, width, height, fps,
        avatar: {
          assetId: 'avatar_src',
          consentId: String(input.avatarConsentId).trim(),
          provider: input.avatarProvider ?? 'videoretalk',
          policy: { mode: 'head-tail', maxLipSyncSec: input.avatarMaxSec ?? 45, headCount: 1, tailCount: 1 },
        },
      },
      tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
      assets: {
        avatar_src: { id: 'avatar_src', hash: createHash('sha1').update(avatarSrc).digest('hex').slice(0, 16), type: 'video', durationSec: durSec, url: avatarSrc, provenance: { source: 'avatar', aiGenerated: !!motionMeta?.aiGenerated, ...(motionMeta ? { model: motionMeta.model, enhancedBy: motionMeta.model, derivedFrom: raw, ...(motionMeta.costUsd ? { costUsd: motionMeta.costUsd } : {}) } : {}) } },
      },
      items: [...items, ...caps],
    };
  } else {
    const videoDir = join(dataRoot(), 'assets/video');
    const stillDir = join(dataRoot(), 'assets/still');
    const videos = existsSync(videoDir) ? readdirSync(videoDir).filter((f) => /\.mp4$/.test(f)) : [];
    const stills = existsSync(stillDir) ? readdirSync(stillDir).filter((f) => /\.(jpg|png)$/.test(f)) : [];
    if (!videos.length) throw new Error('没有口播视频素材（data/assets/video）');

    // 每个机位一条游标：同一素材按句子连续切，不每句从头播
    const durations = new Map<string, number>();
    const cursors = new Map<string, number>();
    const clipDur = (name: string) => {
      if (durations.has(name)) return durations.get(name)!;
      let d = 0;
      try {
        d = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', join(videoDir, name)], { encoding: 'utf8' }).trim());
      } catch { d = 0; }
      durations.set(name, d || 0);
      return durations.get(name)!;
    };

    const download = async (url: string, score: number, durationSec = 0, localPath?: string) => {
      try {
        if (localPath && existsSync(localPath)) {
          const put = putAssetFromFile(localPath, 'broll', 'mp4');
          return { src: put.src, score, durationSec };
        }
        const r = await fetch(url);
        if (!r.ok) return null;
        const put = putAsset(Buffer.from(await r.arrayBuffer()), 'broll', 'mp4');
        return { src: put.src, score, durationSec };
      } catch {
        return null;
      }
    };

    const speakers = detectSpeakers(texts);
    const speakerMode = (input.speakerDetect ?? true) && new Set(speakers).size > 1;
    const clipForSpeaker = new Map<string, string>();
    if (speakerMode) {
      // A → 第 1 个机位，B → 第 2 个，C → 第 3 个（机位不够时回落轮换）
      [...new Set(speakers)].forEach((sp, idx) => clipForSpeaker.set(sp, videos[idx % videos.length]));
    }

    const usedBroll = new Set<string>();
    const matchBroll: BrollMatchFn = deps.matchBroll ?? (async (text, _i, needSec = 0) => {
      const cat = await loadCatalog();
      const pool = filterByMinDuration(cat.items, needSec * 0.9);
      const expanded = expandText(text).expanded;
      const wantPortrait = aspect === '9:16';

      // 1) 词面（同义词扩展后）够强就直接用
      const lex = matchAsset({ text: expanded, wantPortrait, usedIds: usedBroll }, pool);
      if (lex && lex.score >= 3) {
        usedBroll.add(lex.item.id);
        const d = await download(lex.item.url, lex.score, lex.item.durationSec, lex.item.localPath);
        return d ? { ...d, reason: `lex:${lex.item.topics.slice(0, 2).join('/')}` } : null;
      }

      // 2) 语义（扩展文本 embedding）
      try {
        let cache: EmbeddingCache;
        if (existsSync(EMBED_CACHE)) {
          cache = JSON.parse(readFileSync(EMBED_CACHE, 'utf8'));
        } else {
          cache = await buildEmbeddings(cat.items);
          mkdirSync(join(ROOT, 'build'), { recursive: true });
          writeFileSync(EMBED_CACHE, JSON.stringify(cache));
        }
        const q = (await embed([expanded]))[0];
        const hit = semanticMatch(q, pool, cache, { text: expanded, wantPortrait, usedIds: usedBroll, minCos: 0.35 });
        if (hit) {
          usedBroll.add(hit.item.id);
          const d = await download(hit.item.url, hit.score, hit.item.durationSec, hit.item.localPath);
          return d ? { ...d, reason: `sem:${hit.item.topics.slice(0, 2).join('/')}` } : null;
        }
      } catch {
        /* 语义不可用时走弱词面兜底 */
      }

      // 3) 弱词面兜底（默认至少 3 分，避免泛素材）
      if (lex && lex.score >= BROLL_WEAK_MIN) {
        usedBroll.add(lex.item.id);
        const d = await download(lex.item.url, lex.score, lex.item.durationSec, lex.item.localPath);
        return d ? { ...d, reason: `weak:${lex.item.topics.slice(0, 2).join('/')}` } : null;
      }
      return null;
    });

    // 视觉说话人：需要 face-api 依赖，失败就回退剧本映射
    let visualReady = false;
    if (input.visualSpeaker && style === 'talking' && videos.length > 1) {
      try {
        await initVision();
        visualReady = true;
      } catch (e: any) {
        console.warn(`[speaker] 视觉检测不可用，回退剧本映射：${e?.message ?? e}`);
      }
    }

    const items: any[] = [];
    const caps: any[] = [];
    let from = 0;
    let brollCount = 0;
    const brollCap = Math.ceil(sentences.length * (input.brollMaxRatio ?? 0.4));
    const brollInterval = Math.max(2, Math.round(input.brollInterval ?? 2));
    const brollMinSec = Math.max(0, input.brollMinSec ?? 1.0);
    for (let i = 0; i < sentences.length; i++) {
      const s = sentences[i];
      const dur = Math.max(1, Math.round((s.to - s.from) * fps));
      let name = speakerMode ? clipForSpeaker.get(speakers[i])! : videos[i % videos.length];
      let visualPick = '';
      if (visualReady) {
        const scores: Array<{ id: string; activity: number; detected: number }> = [];
        for (const v of videos) {
          try {
            const r = await mouthActivity(join(videoDir, v), cursors.get(v) ?? 0, dur / fps, { samples: 4 });
            scores.push({ id: v, activity: r.activity, detected: r.detected });
          } catch {
            /* 单机位失败不影响整体 */
          }
        }
        const pick = pickSpeaker(scores);
        if (pick) { name = pick.id; visualPick = name; }
      }
      const src = `assets/video/${name}`;
      const durSec = dur / fps;
      let start = cursors.get(name) ?? 0;
      const total = clipDur(name);
      if (start + durSec > total) start = 0;
      cursors.set(name, start + durSec);
      let kind: string = style;
      let params: any =
        style === 'talking'
          ? { src, fit: 'cover', dim: 0.12, startFromSec: +start.toFixed(3) }
          : { src, bg: stills.length ? `assets/still/${stills[i % stills.length]}` : undefined, corner: 'br', size: 0.3, radius: 999, dim: 0.3, startFromSec: +start.toFixed(3) };

      // 口播中按句插 B-roll：从第 2 句起、隔句插、最多 40%
      let brollReason = '';
      const candidate = input.broll && style === 'talking' && i > 0 && i < sentences.length - 1 && (i - 1) % brollInterval === 0 && brollCount < brollCap;
      if (candidate && dur / fps >= brollMinSec) {
        const hit = await matchBroll(s.text, i, dur / fps);
        if (hit) {
          kind = 'broll';
          brollReason = hit.reason ?? '';
          // 素材比句子短 → 循环播放（不再放慢）
          const clipSec = Number(hit.durationSec ?? 0);
          const short = clipSec > 0 && clipSec < dur / fps;
          params = { src: hit.src, fit: 'cover', dim: 0.3, startFromSec: 0, speed: 1, clipDurSec: clipSec, loop: short };
          brollCount += 1;
        }
      }

      items.push({
        id: `s${i + 1}`, type: 'composite', track: 't_video', from, durationInFrames: dur, kind, params,
        ...(brollReason ? { reason: `broll:${brollReason}` } : visualPick ? { reason: `visual:${visualPick}` } : speakerMode ? { reason: `speaker:${speakers[i]}` } : {}),
      });
      caps.push({
        id: `cap${i + 1}`, type: 'caption', track: 't_sub', from, durationInFrames: dur,
        cues: [{ from: 0, to: +(dur / fps).toFixed(3), text: s.text }],
      });
      from += dur;
    }
    d = {
      version: '1.0',
      source: { type: 'script' },
      project: { aspect, width, height, fps },
      tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
      assets: {},
      items: [...items, ...caps],
    };
  }

  const assets: Record<string, any> = {};
  const audioItems: any[] = [];
  let cursor = 0;
  clips.forEach((c, i) => {
    const name = `vo${i + 1}`;
    assets[name] = {
      id: name,
      hash: createHash('sha1').update(c.src).digest('hex').slice(0, 16),
      type: 'audio',
      durationSec: c.durationSec,
      url: c.src,
      provenance: { source: 'ai-gen', aiGenerated: true, model: 'qwen3-tts-flash' },
    };
    const frames = Math.max(1, Math.round(c.durationSec * fps));
    audioItems.push({ id: `vo${i + 1}`, type: 'audio', track: 't_voice', from: cursor, durationInFrames: frames, assetId: name, src: c.src, volume: 1 });
    cursor += frames;
  });
  d.assets = { ...(d.assets ?? {}), ...assets };
  d.items = [...(d.items ?? []), ...audioItems];

  // J-cut：下一句旁白提前进入（只动 t_voice 起点）
  const j = Math.max(0, Math.round((input.jcutSec ?? 0) * fps));
  if (j > 0) {
    for (const it of d.items as any[]) {
      if (it.track === 't_voice' && it.type === 'audio' && it.from > 0 && audioItems.some((a) => a.id === it.id)) {
        it.from = Math.max(0, it.from - j);
      }
    }
  }
  if (!d.tracks.find((x: any) => x.id === 't_voice')) d.tracks.push({ id: 't_voice', type: 'audio', z: 0 });
  if (style === 'avatar') {
    const planned = planAvatarLipSync(d, { mode: 'head-tail', headCount: 1, tailCount: 1, maxLipSyncSec: input.avatarMaxSec ?? 45 });
    d = planned.doc;
  }
  validateDocument(d);

  const entry = createDoc(d);
  return { entry, sentences: texts, warnings };
}
