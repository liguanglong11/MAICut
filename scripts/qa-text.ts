#!/usr/bin/env tsx
/**
 * 文案体检：违规词 + 去气口（P1-6）
 *
 * 用法：
 *   tsx scripts/qa-text.ts --file script.txt
 *   tsx scripts/qa-text.ts --text "我们是行业第一，100%有效"
 *   tsx scripts/qa-text.ts --file script.txt --llm      # 用 qwen3.7-flash 消歧
 *   tsx scripts/qa-text.ts --file script.txt --fillers  # 顺带去气口
 *
 * 有 block 级命中时退出码 1（可用于闸门）。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanBanned } from '../src/compliance/banned.js';
import { adjudicate } from '../src/compliance/adjudicate.js';
import { stripFillersText } from '../src/text/fillers.js';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

const CAT: Record<string, string> = { adlaw: '广告法', industry: '行业', platform: '平台' };

async function main() {
  const file = arg('file');
  const text = file ? readFileSync(resolve(file), 'utf8') : arg('text') ?? '';
  if (!text.trim()) throw new Error('缺少 --file 或 --text');

  const scan = scanBanned(text);
  console.log(`\n=== 违规词（${scan.hits.length} 处）===`);
  if (!scan.hits.length) console.log('  无命中');
  else {
    console.log('  级别  类别    词            上下文');
    for (const h of scan.hits) {
      console.log(`  ${h.severity === 'block' ? '拦' : '警'}    ${CAT[h.category] ?? h.category}  ${h.word.padEnd(12)} ${h.context.replace(/\n/g, ' ')}`);
      console.log(`        规则 ${h.ruleId}｜${h.hint}${h.suggest ? `｜建议：${h.suggest}` : ''}`);
    }
  }

  if (process.argv.includes('--llm')) {
    console.log('\n=== LLM 消歧（qwen3.7-flash）===');
    const judged = await adjudicate(text, scan.hits);
    for (const j of judged) {
      console.log(`  ${j.violation ? '✗ 违规' : '✓ 不算'}  ${j.word}  — ${j.reason}${j.suggestion ? `（建议：${j.suggestion}）` : ''}`);
    }
    const stillBlocked = judged.some((j) => j.violation && j.severity === 'block');
    if (!stillBlocked) console.log('  （消歧后无 block 级违规）');
  }

  if (process.argv.includes('--fillers')) {
    const f = stripFillersText(text, { aggressive: process.argv.includes('--aggressive') });
    console.log(`\n=== 去气口（删了 ${f.removed.length} 处：${[...new Set(f.removed)].join('、') || '无'}）===`);
    console.log(f.text);
  }

  process.exit(scan.blocked ? 1 : 0);
}

main().catch((e) => {
  console.error('QA FAILED:', e?.message ?? e);
  process.exit(2);
});
