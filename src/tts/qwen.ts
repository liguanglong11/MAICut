/**
 * TTS：qwen3-tts-flash（2026-12-03 选定）
 *
 * 选它的理由：A/B 听感与 CosyVoice 相当，单价 0.8 元/万字符更低，HTTP 直连、同一个百炼 key。
 * 接口：POST /api/v1/services/aigc/multimodal-generation/generation → 返回音频 URL。
 *
 * 设计要点：**逐句合成**，每句一个文件 + 实测时长（排镜的唯一依据）。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const FFPROBE = join(ROOT, 'bin/ffprobe');
const ENDPOINT = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

export const TTS_MODEL = 'qwen3-tts-flash';
export const TTS_VOICES = ['Cherry', 'Serena', 'Ethan'] as const;
export type TtsVoice = (typeof TTS_VOICES)[number];

export type TtsOptions = {
  voice?: TtsVoice | string;
  model?: string;
  timeoutMs?: number;
};

export type TtsResult = { file: string; durationSec: number; chars: number; voice: string; model: string };

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  try {
    const s = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
    const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
    if (k) return k;
  } catch {
    /* ignore */
  }
  throw new Error('未找到 API_KEY（.env.local 或 DASHSCOPE_API_KEY）');
}

function probeDuration(file: string): number {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], {
    encoding: 'utf8',
  });
  const d = Number(String(r.stdout ?? '').trim());
  return Number.isFinite(d) && d > 0 ? d : NaN;
}

/** 合成一句，落盘并返回实测时长 */
export async function synthesize(text: string, outFile: string, opts: TtsOptions = {}): Promise<TtsResult> {
  if (!text.trim()) throw new Error('空文本');
  const voice = String(opts.voice ?? 'Cherry');
  const model = String(opts.model ?? TTS_MODEL);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 60000);
  let r: Response;
  try {
    r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: { text, voice } }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  const j: any = await r.json();
  if (!r.ok) throw new Error(`TTS ${r.status} ${j?.code ?? ''} ${j?.message ?? ''}`.slice(0, 200));
  const url = j?.output?.audio?.url;
  if (!url) throw new Error(`TTS 未返回音频 URL：${JSON.stringify(j).slice(0, 200)}`);

  const bin = Buffer.from(await (await fetch(url)).arrayBuffer());
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, bin);

  const durationSec = probeDuration(outFile);
  if (!Number.isFinite(durationSec)) throw new Error(`无法读取音频时长：${outFile}`);

  return { file: outFile, durationSec, chars: j?.usage?.characters ?? text.length, voice, model };
}
