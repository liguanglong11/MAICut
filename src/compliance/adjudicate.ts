/**
 * 违规词二次判定（LLM，qwen3.7-flash）
 *
 * 规则命中后，用 LLM 看上下文消歧：
 *   - 「第一步 / 第一个方法」→ 序数，不算违规
 *   - 「行业第一」→ 绝对化用语，算
 * 失败时**失败兜底（fail-closed）**：按规则结论保留命中，宁可多拦不可漏拦。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Hit } from './banned.js';

export type AdjudicatedHit = Hit & { violation: boolean; reason: string; suggestion?: string };

const BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = 'qwen3.7-flash';

function apiKey(): string | undefined {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  try {
    const p = resolve(process.cwd(), '.env.local');
    const s = readFileSync(p, 'utf8');
    return (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  } catch {
    return undefined;
  }
}

const SYSTEM = `你是中文广告合规审核员。用户给你「原句」和「规则命中的词」，逐条判断是否真的违规。
判定要点：
- 序数用法不算：第一步、第一次、第一个方法、第一节课。
- 时间/程度词不算：最后、最近、最终、最初。
- 绝对化用语、疗效承诺、收益承诺、站外导流才算违规。
只输出 JSON：{"items":[{"word":"命中词","violation":true或false,"reason":"一句话","suggestion":"可替换说法，没有就空串"}]}`;

export async function adjudicate(text: string, hits: Hit[], opts: { model?: string; timeoutMs?: number } = {}): Promise<AdjudicatedHit[]> {
  if (!hits.length) return [];
  const key = apiKey();
  if (!key) throw new Error('未找到 API_KEY（.env.local 或 DASHSCOPE_API_KEY）');

  const body = {
    model: opts.model ?? DEFAULT_MODEL,
    temperature: 0,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: JSON.stringify({ text, hits: hits.map((h) => ({ word: h.word, hint: h.hint })) }) },
    ],
  };

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 20000);
    const r = await fetch(BASE, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const j: any = await r.json();
    if (!r.ok) throw new Error(`LLM ${r.status} ${j?.error?.code ?? ''}`);
    const raw = String(j.choices?.[0]?.message?.content ?? '');
    const m = raw.match(/\{[\s\S]*\}/);
    const parsed = m ? JSON.parse(m[0]) : { items: [] };
    const items: any[] = Array.isArray(parsed.items) ? parsed.items : [];

    return hits.map((h) => {
      const found = items.find((x) => String(x.word ?? '').trim() === h.word) ?? items.find((x) => String(x.word ?? '').includes(h.word));
      if (!found) return { ...h, violation: h.severity === 'block', reason: 'LLM 未返回该词，按规则结论' };
      return {
        ...h,
        violation: found.violation !== false,
        reason: String(found.reason ?? ''),
        suggestion: String(found.suggestion ?? '') || h.suggest,
      };
    });
  } catch (e: any) {
    // fail-closed：规则说拦就拦
    return hits.map((h) => ({ ...h, violation: h.severity === 'block', reason: `判定失败（${e.message}），按规则结论` }));
  }
}
