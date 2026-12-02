#!/usr/bin/env tsx
/**
 * 卡文提炼小横评（2026-12-03）
 *
 * 同一批中文句子，让多个模型各产出一个 ≤8 字的「标签」，
 * 统计：JSON 合法率 / 长度合规 / 是否字幕子串（R8 违例）/ 前缀复制。
 *
 * 用法：tsx scripts/model-bakeoff.ts
 * 密钥从 .env.local 的 API_KEY 读，不写进代码。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const env = readFileSync(resolve(ROOT, '.env.local'), 'utf8');
const KEY = (env.match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
if (!KEY) throw new Error('缺少 .env.local 的 API_KEY');

const BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

const SENTENCES = [
  '房租占了总成本的百分之六十。',
  '不是房租贵，而是选址错了。',
  '大家好，今天讲三个要点。',
  '第一，先看成本结构。',
  '这个方案三个月就能回本。',
  '我们去年开了十二家门店。',
  '关键是让客户自己愿意转发。',
  '如果你也遇到这个问题，评论区打一。',
  '大多数人都忽略了选址这件事。',
  '三家店同时开业，当天排队两百米。',
];

const MODELS = ['qwen3.7-flash', 'qwen3.7-plus', 'glm-5.3', 'kimi-k3', 'deepseek-v4.1-flash'];

const SYSTEM = `你是短视频卡文编辑。把用户给的中文句子压成一个「标签」。
硬规则：
1. 不超过 8 个汉字（数字算 1 个）。
2. 必须是名词短语或数字标签，不要动词开头、不要标点。
3. 不能是原句的连续子串（必须改写，例如把「成本结构」写成「成本拆解」）。
4. 只输出 JSON：{"short":"..."}，不要解释。`;

type Row = { text: string; raw: string; short: string; ok: boolean; len: number; substring: boolean; prefix: boolean };

function isSubstring(short: string, text: string) {
  return short.length >= 2 && text.includes(short);
}

async function call(model: string, text: string): Promise<string> {
  const r = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: text },
      ],
      temperature: 0,
      max_tokens: 60,
    }),
  });
  const j: any = await r.json();
  if (!r.ok) throw new Error(`${model} ${r.status} ${j?.error?.code ?? ''}`);
  return String(j.choices?.[0]?.message?.content ?? '');
}

async function main() {
  const out: Record<string, Row[]> = {};
  for (const model of MODELS) {
    const rows: Row[] = [];
    for (const text of SENTENCES) {
      try {
        const raw = await call(model, text);
        let short = '';
        let ok = false;
        try {
          const m = raw.match(/\{[\s\S]*\}/);
          short = m ? String(JSON.parse(m[0]).short ?? '') : '';
          ok = !!short;
        } catch {
          ok = false;
        }
        rows.push({
          text,
          raw: raw.slice(0, 80),
          short,
          ok,
          len: [...short].length,
          substring: isSubstring(short, text),
          prefix: short.length >= 3 && text.startsWith(short),
        });
      } catch (e: any) {
        rows.push({ text, raw: `ERR ${e.message}`, short: '', ok: false, len: 0, substring: false, prefix: false });
      }
    }
    out[model] = rows;
  }

  console.log('\n模型              合法率  平均字数  ≤8字率  子串率  前缀率');
  for (const model of MODELS) {
    const rows = out[model];
    const valid = rows.filter((r) => r.ok);
    const avg = valid.length ? valid.reduce((a, r) => a + r.len, 0) / valid.length : 0;
    const lenOk = valid.filter((r) => r.len <= 8).length / (valid.length || 1);
    const sub = valid.filter((r) => r.substring).length / (valid.length || 1);
    const pre = valid.filter((r) => r.prefix).length / (valid.length || 1);
    console.log(
      `${model.padEnd(18)} ${(valid.length / rows.length * 100).toFixed(0).padStart(4)}%  ${avg.toFixed(1).padStart(7)}  ${(lenOk * 100).toFixed(0).padStart(5)}%  ${(sub * 100).toFixed(0).padStart(5)}%  ${(pre * 100).toFixed(0).padStart(5)}%`,
    );
  }

  console.log('\n=== 逐句对照（前 5 句）===');
  for (const text of SENTENCES.slice(0, 5)) {
    console.log(`\n原句：${text}`);
    for (const model of MODELS) {
      const r = out[model].find((x) => x.text === text)!;
      console.log(`  ${model.padEnd(18)} ${r.short || '—'}  ${r.substring ? '(子串)' : ''}`);
    }
  }
}

main().catch((e) => {
  console.error('BAKEOFF FAILED:', e?.message ?? e);
  process.exit(1);
});
