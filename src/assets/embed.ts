/**
 * 文本向量（Qwen embedding）
 *
 * 用百炼 OpenAI 兼容端点，批量 10 条/请求（保守值）。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ENDPOINT = 'https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings';
export const EMBED_MODEL = 'qwen3.7-text-embedding-flash';

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('缺少 API_KEY');
  return k;
}

export async function embed(texts: string[], opts: { model?: string; batchSize?: number } = {}): Promise<number[][]> {
  const model = opts.model ?? EMBED_MODEL;
  const batchSize = opts.batchSize ?? 10;
  const out: number[][] = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: batch, encoding_format: 'float' }),
    });
    const j: any = await r.json();
    if (!r.ok) throw new Error(`embedding ${r.status} ${j?.error?.code ?? ''} ${j?.error?.message ?? ''}`.slice(0, 200));
    const data = (j.data ?? []).slice().sort((a: any, b: any) => a.index - b.index);
    for (const d of data) out.push(d.embedding as number[]);
  }

  return out;
}
