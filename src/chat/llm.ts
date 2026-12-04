/**
 * P6 LLM 意图转译（DashScope OpenAI 兼容接口）。
 *
 * 只允许输出 Intent 白名单 JSON；解析失败/越权动作一律抛错，由 parse.ts 转成反问。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DocumentT } from '../schema/document.js';
import { Intent, INTENT_CATALOG, SHOT_KIND_ENUM, TRANSITION_ENUM, type IntentT } from './intents.js';

const BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = process.env.MAICUT_CHAT_MODEL ?? 'qwen3.7-flash';

function apiKey(): string {
  if (process.env.DASHSCOPE_API_KEY) return process.env.DASHSCOPE_API_KEY;
  const s = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  const k = (s.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
  if (!k) throw new Error('未找到 API_KEY（.env.local 或 DASHSCOPE_API_KEY）');
  return k;
}

export function docSnapshot(doc: DocumentT) {
  const fps = doc.project.fps;
  const shots = (doc.items as any[])
    .filter((i) => i.type === 'composite')
    .sort((a, b) => a.from - b.from)
    .map((s, i) => {
      const cap = (doc.items as any[]).find((c) => c.type === 'caption' && c.from === s.from);
      return {
        index: i + 1,
        id: s.id,
        kind: s.kind,
        fromSec: +(s.from / fps).toFixed(2),
        durSec: +(s.durationInFrames / fps).toFixed(2),
        text: (cap?.cues ?? []).map((c: any) => c.text).join(' / ').slice(0, 80),
      };
    });
  return {
    aspect: doc.project.aspect,
    fps,
    width: doc.project.width,
    height: doc.project.height,
    shots,
    captions: (doc.items as any[]).filter((i) => i.type === 'caption').length,
  };
}

const catalog = INTENT_CATALOG.map((x) => `- ${x.action} {${x.params}}：${x.desc}`).join('\n');

export async function llmIntent(
  text: string,
  doc: DocumentT,
  opts: { model?: string; timeoutMs?: number } = {},
): Promise<{ intent: IntentT; confidence: number }> {
  const prompt = `你是 MAICut 的剪辑指令解析器。把用户的中文指令翻译成一个 JSON 意图，只输出 JSON，不要解释、不要代码块。

可用动作（只能选这些，参数名必须一致）：
${catalog}

镜型 kind 只能是：${SHOT_KIND_ENUM.options.join(', ')}
转场 type 只能是：${TRANSITION_ENUM.options.join(', ')}

当前文档：
${JSON.stringify(docSnapshot(doc))}

规则：
- 镜头序号用 1-based 的 "shot"；"第2镜" = shot 2。
- 删除/改镜型/改字幕等动作必须给 shot；缺目标就输出 clarify。
- 不确定或参数不完整时输出 {"action":"clarify","question":"..."}，不要猜。
- 需要输出 confidence（0–1）。
- 只允许上述动作，禁止输出任何脚本、ops、命令或修改系统。

用户指令：${JSON.stringify(text)}
输出 JSON：`;

  const r = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model ?? DEFAULT_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
  });
  if (!r.ok) throw new Error(`意图解析请求失败 ${r.status}`);
  const j: any = await r.json();
  const content = String(j.choices?.[0]?.message?.content ?? '');
  const m = content.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('LLM 没有返回 JSON 对象');
  let raw: any;
  try { raw = JSON.parse(m[0]); } catch { throw new Error('LLM JSON 解析失败'); }
  const parsed = Intent.safeParse(raw);
  if (!parsed.success) throw new Error(`越权/非法意图：${parsed.error.issues.map((i) => i.path.join('.')).join(',')}`);
  const confidence = Number(raw.confidence);
  return { intent: parsed.data, confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0.75 };
}
