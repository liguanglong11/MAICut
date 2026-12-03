/**
 * 实时 ASR（paraformer-realtime-v2，WebSocket 流式）
 *
 * 用途：给每句 TTS 音频打「字词级时间戳」，供卡拉 OK 逐字着色。
 * 不依赖公网 URL，本地 wav 直接推流。
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const DEPS = process.env.WS_DEPS ?? join(ROOT, 'vendor/wsdeps');

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(join(ROOT, '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('未找到 API_KEY');
  return k;
}

export type WordTiming = { w: string; from: number; to: number };

/** ASR 部分结果会有 0 时长/时间倒挂，这里做单调化，保证卡拉 OK 能逐字推进 */
export function normalizeWords(words: WordTiming[]): WordTiming[] {
  const out: WordTiming[] = [];
  let prev = 0;
  for (const w of words) {
    if (!w.w) continue;
    let from = Math.max(prev, Number(w.from) || 0);
    let to = Math.max(from + 0.05, Number(w.to) || 0);
    out.push({ w: w.w, from: +from.toFixed(3), to: +to.toFixed(3) });
    prev = to;
  }
  return out;
}

export async function alignWords(file: string, opts: { model?: string; timeoutMs?: number } = {}): Promise<WordTiming[]> {
  const req = createRequire(join(DEPS, 'package.json'));
  const WebSocket = req('ws');
  const pcm = execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 128 * 1024 * 1024 });
  const key = apiKey();
  const model = opts.model ?? 'paraformer-realtime-v2';
  const taskId = randomUUID();

  return await new Promise<WordTiming[]>((ok, fail) => {
    const ws = new WebSocket('wss://dashscope.aliyuncs.com/api-ws/v1/inference', { headers: { Authorization: `bearer ${key}` } });
    let latest: WordTiming[] = [];
    let final: WordTiming[] = [];
    const timer = setTimeout(() => { try { ws.close(); } catch {} fail(new Error('ASR 超时')); }, opts.timeoutMs ?? 60_000);

    ws.on('open', () => {
      ws.send(JSON.stringify({
        header: { action: 'run-task', task_id: taskId, streaming: 'duplex' },
        payload: {
          task_group: 'audio', task: 'asr', function: 'recognition', model,
          parameters: { format: 'pcm', sample_rate: 16000, language_hints: ['zh'] },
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
        for (let i = 0; i < pcm.length; i += chunk) ws.send(pcm.subarray(i, Math.min(i + chunk, pcm.length)));
        ws.send(JSON.stringify({ header: { action: 'finish-task', task_id: taskId, streaming: 'duplex' }, payload: { input: {} } }));
      } else if (ev === 'result-generated') {
        const sent = msg.payload?.output?.sentence;
        const words = sent?.words;
        if (Array.isArray(words) && words.length) {
          const mapped = words
            .map((w: any) => ({ w: String(w.text ?? ''), from: Number(w.begin_time ?? 0) / 1000, to: Number(w.end_time ?? 0) / 1000 }))
            .filter((w: WordTiming) => w.w && w.to > w.from);
          if (mapped.length) latest = mapped;
          if (sent?.sentence_end === true && mapped.length) final = mapped;
        }
      } else if (ev === 'task-finished') {
        clearTimeout(timer);
        ws.close();
        ok(normalizeWords(final.length ? final : latest));
      } else if (ev === 'task-failed') {
        clearTimeout(timer);
        ws.close();
        fail(new Error(`ASR 失败：${msg.header?.error_message ?? 'unknown'}`));
      }
    });
    ws.on('error', (e: any) => { clearTimeout(timer); fail(e); });
  });
}
