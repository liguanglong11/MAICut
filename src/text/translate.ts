/**
 * 字幕翻译（中 → 英），用于双语 SRT
 *
 * 走 DashScope OpenAI 兼容接口，一次批量翻译，返回与输入等长的数组。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = 'qwen3.7-flash';

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('未找到 API_KEY（.env.local 或 DASHSCOPE_API_KEY）');
  return k;
}

export async function translateBatch(texts: string[], opts: { model?: string; timeoutMs?: number } = {}): Promise<string[]> {
  if (!texts.length) return [];
  const prompt = `把下面每行中文翻译成自然、简洁的英文字幕。只输出 JSON 字符串数组，长度必须与输入一致，不要解释。\n${JSON.stringify(texts)}`;
  const r = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model ?? DEFAULT_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
  });
  if (!r.ok) throw new Error(`翻译请求失败 ${r.status}`);
  const j: any = await r.json();
  const content = String(j.choices?.[0]?.message?.content ?? '');
  const m = content.match(/\[[\s\S]*\]/);
  if (!m) throw new Error('翻译结果不是 JSON 数组');
  const arr = JSON.parse(m[0]);
  if (!Array.isArray(arr) || arr.length !== texts.length) throw new Error('翻译数量与字幕条数不一致');
  return arr.map((x) => String(x));
}
