#!/usr/bin/env tsx
/**
 * 词时间 → 句子 → 规则排镜 → document（P1-3）
 *
 * 用法：
 *   tsx scripts/plan-document.ts --words docs/samples/words.sample.json --out doc.json
 *   tsx scripts/plan-document.ts --words ... --post http://127.0.0.1:8902
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitSentences } from '../src/ingest/sentences.js';
import { planDocument } from '../src/plan/director.js';
import { validateDocument } from '../src/schema/document.js';
import { formatGate } from '../src/compliance/gate.js';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const wordsPath = arg('words');
  if (!wordsPath) throw new Error('缺少 --words');
  const raw = JSON.parse(readFileSync(resolve(wordsPath), 'utf8'));
  const words = Array.isArray(raw) ? raw : raw.words;
  if (!Array.isArray(words) || !words.length) throw new Error('words 为空');

  const sentences = splitSentences(words, { maxChars: Number(arg('maxChars', '24')) });
  const { doc, decisions, compliance } = planDocument(sentences, {
    fps: Number(arg('fps', '30')),
    width: Number(arg('width', '1080')),
    height: Number(arg('height', '1920')),
    aspect: arg('aspect') as any,
  });
  validateDocument(doc);

  console.log(`句子 ${sentences.length} → 镜头 ${decisions.length}`);
  console.log('角色         镜型      理由');
  for (const d of decisions) console.log(`${d.role.padEnd(11)} ${d.kind.padEnd(9)} ${d.reason}`);

  if (compliance) {
    console.log('\n--- 合规体检 ---');
    for (const line of formatGate(compliance)) console.log(line);
    if (compliance.blocked && !process.argv.includes('--allow-issues')) {
      console.error(`\n有 ${compliance.blockCount} 处 block 级违规，已停止（--allow-issues 可继续）`);
      process.exit(1);
    }
  }

  const out = arg('out');
  if (out) {
    writeFileSync(resolve(out), JSON.stringify(doc, null, 2));
    console.log(`doc -> ${resolve(out)}`);
  }

  const post = arg('post');
  if (post) {
    const r = await fetch(post.replace(/\/$/, '') + '/api/doc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doc }),
    });
    const j: any = await r.json();
    console.log(`POST -> ${r.status} ${JSON.stringify({ id: j.id, version: j.version, code: j.code })}`);
    if (!r.ok) process.exit(1);
  }
}

main().catch((e) => {
  console.error('PLAN FAILED:', e?.message ?? e);
  process.exit(1);
});
