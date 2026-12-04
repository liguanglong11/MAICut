/**
 * 实时 ASR（paraformer-realtime-v2，WebSocket 流式）
 *
 * 两个用途：
 *   1. `alignWords(file)`：给单句 TTS 音频打「字词级时间戳」（卡拉 OK 逐字着色）。
 *   2. `transcribeLong(pcm)`：整段口播（可 >60s）转写，分段 + 重叠合并。
 *
 * 不依赖公网 URL，本地音/视频直接推流。
 *
 * 重要：paraformer 的 word 时间会压缩停顿（实测 0.7s 停顿只报 0.24s），
 * 但 `sentence.begin_time/end_time` 是准确的句级锚点。因此整段转写保留
 * **句子分组**，断句与镜头入点用句级时间，而不是靠词间 gap 猜。
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const DEPS = process.env.WS_DEPS ?? join(ROOT, 'vendor/wsdeps');

export const ASR_MODEL = 'paraformer-realtime-v2';
/** 16k 单声道 s16le：每秒 32000 字节 */
const PCM_BYTES_PER_SEC = 16_000 * 2;

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(join(ROOT, '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('未找到 API_KEY');
  return k;
}

/** 本地音/视频 → 16k 单声道 s16le PCM */
export function toPcm(file: string): Buffer {
  return execFileSync(
    FFMPEG,
    ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
    { maxBuffer: 256 * 1024 * 1024 },
  );
}

export type WordTiming = { w: string; from: number; to: number; confidence?: number };

/** ASR 的一个句子（时间绝对，秒） */
export type AsrSentence = { id: string; text: string; from: number; to: number; words: WordTiming[] };

/** ASR 部分结果会有 0 时长/时间倒挂，这里做单调化，保证卡拉 OK 能逐字推进 */
export function normalizeWords(words: WordTiming[]): WordTiming[] {
  const out: WordTiming[] = [];
  let prev = 0;
  for (const w of words) {
    if (!w.w) continue;
    let from = Math.max(prev, Number(w.from) || 0);
    let to = Math.max(from + 0.05, Number(w.to) || 0);
    out.push({ w: w.w, from: +from.toFixed(3), to: +to.toFixed(3), ...(Number.isFinite(w.confidence) ? { confidence: w.confidence } : {}) });
    prev = to;
  }
  return out;
}

export type AsrOptions = {
  model?: string;
  timeoutMs?: number;
  language?: string;
  /** 分段进度（长音频） */
  onChunk?: (done: number, total: number) => void;
};

export type AsrResult = { all: WordTiming[]; last: WordTiming[]; sentences: AsrSentence[] };

const ms = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? n / 1000 : null;
};


/**
 * ASR 的 `words[].text` 不带标点，标点只在 `sentence.text`。
 * 把句文本里的标点/空格并回前一个词，保证字幕文本与断句（。！？）可用。
 */
export function attachPunctuation(words: WordTiming[], text: string): WordTiming[] {
  if (!text) return words;
  const out: WordTiming[] = [];
  let pos = 0;
  let matched = 0;
  for (const w of words) {
    const idx = text.indexOf(w.w, pos);
    if (idx < 0) {
      out.push({ ...w });
      continue;
    }
    const gap = text.slice(pos, idx);
    if (gap && out.length) out[out.length - 1] = { ...out[out.length - 1], w: out[out.length - 1].w + gap };
    out.push({ ...w });
    pos = idx + w.w.length;
    matched += 1;
  }
  if (!matched) return words;
  const tail = text.slice(pos);
  if (tail && out.length) out[out.length - 1] = { ...out[out.length - 1], w: out[out.length - 1].w + tail };
  return out;
}

function toSentence(sent: any, fallbackId: string): AsrSentence | null {
  const raw = sent?.words;
  if (!Array.isArray(raw) || !raw.length) return null;
  const words = raw
    .map((w: any) => ({
      w: String(w.text ?? ''),
      from: Number(w.begin_time ?? 0) / 1000,
      to: Number(w.end_time ?? 0) / 1000,
      confidence: Number.isFinite(Number(w.confidence)) ? Number(w.confidence) : undefined,
    }))
    .filter((w: WordTiming) => w.w && w.to > w.from);
  if (!words.length) return null;
  const from = ms(sent?.begin_time) ?? words[0].from;
  const to = ms(sent?.end_time) ?? words[words.length - 1].to;
  const id = sent?.sentence_id != null ? String(sent.sentence_id) : fallbackId;
  // 标点只在 sentence.text 里：并回词尾后再拼字幕文本，断句才有 。！？
  const withPunct = attachPunctuation(words, String(sent?.text ?? ''));
  return { id, text: withPunct.map((w) => w.w).join(''), from, to: Math.max(from + 0.05, to), words: withPunct };
}

/**
 * 一次 WebSocket 连接转写一段 PCM。
 * `sentences` 保留句级 begin/end 与标点；`all` 是展平后的词（兼容旧调用）。
 */
export function transcribePcm(pcm: Buffer, opts: AsrOptions = {}): Promise<AsrResult> {
  const req = createRequire(join(DEPS, 'package.json'));
  const WebSocket = req('ws');
  const key = apiKey();
  const model = opts.model ?? ASR_MODEL;
  const taskId = randomUUID();
  const timeoutMs = opts.timeoutMs ?? Math.max(60_000, Math.ceil((pcm.length / PCM_BYTES_PER_SEC) * 3_000));

  return new Promise<AsrResult>((ok, fail) => {
    const ws = new WebSocket('wss://dashscope.aliyuncs.com/api-ws/v1/inference', { headers: { Authorization: `bearer ${key}` } });
    /** sentence_id → 已完成句 */
    const finals = new Map<string, AsrSentence>();
    /** sentence_id → 尚未结束的部分结果 */
    const partials = new Map<string, AsrSentence>();
    let done = false;
    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* ignore */ }
      if (err) return fail(err);
      const byId = new Map<string, AsrSentence>();
      for (const [id, s] of finals) byId.set(id, s);
      for (const [id, s] of partials) if (!byId.has(id)) byId.set(id, s);
      const sentences = [...byId.values()]
        .sort((a, b) => a.from - b.from)
        .map((s) => ({ ...s, words: normalizeWords(s.words) }))
        .filter((s) => s.words.length > 0);
      const all = normalizeWords(sentences.flatMap((s) => s.words));
      const last = sentences.length ? sentences[sentences.length - 1].words : all;
      ok({ all, last, sentences });
    };
    const timer = setTimeout(() => finish(new Error('ASR 超时')), timeoutMs);

    ws.on('open', () => {
      ws.send(JSON.stringify({
        header: { action: 'run-task', task_id: taskId, streaming: 'duplex' },
        payload: {
          task_group: 'audio', task: 'asr', function: 'recognition', model,
          parameters: { format: 'pcm', sample_rate: 16000, language_hints: [opts.language ?? 'zh'] },
          input: {},
        },
      }));
    });
    ws.on('message', (raw: Buffer) => {
      let msg: any;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      const ev = msg.header?.event;
      if (ev === 'task-started') {
        const chunk = 3200;
        for (let i = 0; i < pcm.length; i += chunk) {
          ws.send(pcm.subarray(i, Math.min(i + chunk, pcm.length)));
        }
        ws.send(JSON.stringify({ header: { action: 'finish-task', task_id: taskId, streaming: 'duplex' }, payload: { input: {} } }));
      } else if (ev === 'result-generated') {
        const sent = msg.payload?.output?.sentence;
        const fallbackId = `t${Math.round((ms(sent?.begin_time) ?? 0) * 10)}`;
        const parsed = toSentence(sent, fallbackId);
        if (parsed) {
          if (sent?.sentence_end === true) {
            finals.set(parsed.id, parsed);
            partials.delete(parsed.id);
          } else {
            partials.set(parsed.id, parsed);
          }
        }
      } else if (ev === 'task-finished') {
        finish();
      } else if (ev === 'task-failed') {
        finish(new Error(`ASR 失败：${msg.header?.error_message ?? 'unknown'}`));
      }
    });
    ws.on('error', (e: any) => finish(e instanceof Error ? e : new Error(String(e?.message ?? e))));
  });
}

/** 单句：只取最后一句的词（TTS 一句一文件） */
export async function alignWords(file: string, opts: AsrOptions = {}): Promise<WordTiming[]> {
  const r = await transcribePcm(toPcm(file), opts);
  return normalizeWords(r.last);
}

/* ---------- 长音频：分段 + 重叠 + 按句合并 ---------- */

export type ChunkPlan = { index: number; start: number; end: number };

/** 按秒切段；相邻段重叠 `overlapSec`（默认 0.5s），最后一段贴到尾。 */
export function planChunks(durationSec: number, chunkSec = 60, overlapSec = 0.5): ChunkPlan[] {
  const total = Math.max(0, durationSec);
  const len = Math.max(1, chunkSec);
  const ov = Math.max(0, Math.min(overlapSec, len / 4));
  const out: ChunkPlan[] = [];
  let start = 0;
  while (start < total - 1e-6) {
    const end = Math.min(total, start + len);
    out.push({ index: out.length, start: +start.toFixed(3), end: +end.toFixed(3) });
    if (end >= total - 1e-6) break;
    start = end - ov;
  }
  return out.length ? out : [{ index: 0, start: 0, end: 0 }];
}

/**
 * 合并各段句子：重叠区的句子按「句中点」归属前/后段；近似重复只留词多的。
 * 入参句子应为**绝对时间**（调用方已加段起点）。
 */
export function mergeChunkSentences(chunks: Array<ChunkPlan & { sentences: AsrSentence[] }>): AsrSentence[] {
  const out: AsrSentence[] = [];
  for (let i = 0; i < chunks.length; i++) {
    let arr = chunks[i].sentences;
    if (i > 0) {
      const cut = (chunks[i - 1].end + chunks[i].start) / 2;
      arr = arr.filter((s) => (s.from + s.to) / 2 >= cut - 1e-6);
    }
    if (i < chunks.length - 1) {
      const cut = (chunks[i].end + chunks[i + 1].start) / 2;
      arr = arr.filter((s) => (s.from + s.to) / 2 < cut + 1e-6);
    }
    out.push(...arr);
  }
  out.sort((a, b) => a.from - b.from);
  const dedup: AsrSentence[] = [];
  for (const s of out) {
    const prev = dedup[dedup.length - 1];
    if (prev && Math.abs(s.from - prev.from) < 0.3 && Math.abs(s.to - prev.to) < 0.6) {
      if (s.words.length > prev.words.length) dedup[dedup.length - 1] = s;
      continue;
    }
    dedup.push(s);
  }
  return dedup.map((s) => ({ ...s, text: s.words.map((w) => w.w).join(''), words: normalizeWords(s.words) }));
}

/**
 * 合并各段词（旧接口，保留给仅需词级的调用/测试）。
 * 入参 words 应为绝对时间；重叠区按「词中点」归属前/后段。
 */
export function mergeChunkWords(chunks: Array<ChunkPlan & { words: WordTiming[] }>): WordTiming[] {
  const out: WordTiming[] = [];
  for (let i = 0; i < chunks.length; i++) {
    let words = chunks[i].words;
    if (i > 0) {
      const cut = (chunks[i - 1].end + chunks[i].start) / 2;
      words = words.filter((w) => (w.from + w.to) / 2 >= cut - 1e-6);
    }
    if (i < chunks.length - 1) {
      const cut = (chunks[i].end + chunks[i + 1].start) / 2;
      words = words.filter((w) => (w.from + w.to) / 2 < cut + 1e-6);
    }
    out.push(...words);
  }
  out.sort((a, b) => a.from - b.from);
  return normalizeWords(out);
}

/**
 * 整段 PCM 转写：≤60s 单次；更长则切段、0.5s 重叠、按句合并去重。
 * 单段失败重试一次；仍失败抛错（调用方保留原片，不产生半成品文档）。
 */
export async function transcribeLong(pcm: Buffer, opts: AsrOptions & { chunkSec?: number; overlapSec?: number } = {}): Promise<AsrSentence[]> {
  const durationSec = pcm.length / PCM_BYTES_PER_SEC;
  const chunkSec = Math.max(10, opts.chunkSec ?? 60);
  const overlapSec = opts.overlapSec ?? 0.5;
  const plans = durationSec <= chunkSec + 1e-6
    ? [{ index: 0, start: 0, end: +durationSec.toFixed(3) }]
    : planChunks(durationSec, chunkSec, overlapSec);

  const chunks: Array<ChunkPlan & { sentences: AsrSentence[] }> = [];
  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    const slice = pcm.subarray(Math.floor(p.start * PCM_BYTES_PER_SEC), Math.min(pcm.length, Math.ceil(p.end * PCM_BYTES_PER_SEC)));
    let r: AsrResult | null = null;
    let lastErr: any = null;
    for (let attempt = 0; attempt < 2 && !r; attempt++) {
      try {
        r = await transcribePcm(slice, opts);
      } catch (e) {
        lastErr = e;
      }
    }
    if (!r) throw lastErr instanceof Error ? lastErr : new Error(`ASR 分段 ${i + 1} 失败`);
    const sentences = r.sentences.map((s) => ({
      ...s,
      from: +(s.from + p.start).toFixed(3),
      to: +(s.to + p.start).toFixed(3),
      words: s.words.map((w) => ({ ...w, from: +(w.from + p.start).toFixed(3), to: +(w.to + p.start).toFixed(3) })),
    }));
    chunks.push({ ...p, sentences });
    opts.onChunk?.(i + 1, plans.length);
  }
  if (chunks.length === 1) return mergeChunkSentences(chunks);
  return mergeChunkSentences(chunks);
}

/** 文件入口：转写成句子组 */
export async function transcribeLongAudio(file: string, opts: AsrOptions & { chunkSec?: number; overlapSec?: number } = {}): Promise<AsrSentence[]> {
  return transcribeLong(toPcm(file), opts);
}

/** 只要展平词级时间（兼容旧调用） */
export async function alignLongPcm(pcm: Buffer, opts: AsrOptions & { chunkSec?: number; overlapSec?: number } = {}): Promise<WordTiming[]> {
  const sentences = await transcribeLong(pcm, opts);
  return normalizeWords(sentences.flatMap((s) => s.words));
}

export async function alignLongAudio(file: string, opts: AsrOptions & { chunkSec?: number; overlapSec?: number } = {}): Promise<WordTiming[]> {
  return alignLongPcm(toPcm(file), opts);
}
