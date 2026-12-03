#!/usr/bin/env tsx
/**
 * B-roll 人工复核表：给文档里每句字幕打印匹配结果，方便 eyeball 后标注
 *
 * 用法：tsx scripts/review-broll.ts build/doc15.json
 */
import { readFileSync } from 'node:fs';
import { loadCatalog } from '../src/assets/catalog.js';
import { semanticMatch, type EmbeddingCache } from '../src/assets/semantic.js';
import { matchAsset } from '../src/assets/match.js';
import { expandText } from '../src/assets/synonyms.js';
import { embed } from '../src/assets/embed.js';

const file = process.argv[2];
if (!file) {
  console.error('用法：tsx scripts/review-broll.ts <doc.json>');
  process.exit(1);
}
const doc = JSON.parse(readFileSync(file, 'utf8'));
const sentences: string[] = [];
for (const it of doc.items ?? []) {
  if (it.type === 'caption') for (const c of it.cues ?? []) if (c.text) sentences.push(String(c.text));
}
if (!sentences.length) {
  console.error('文档里没有字幕');
  process.exit(1);
}
const cat = await loadCatalog();
const cache: EmbeddingCache = JSON.parse(readFileSync('build/broll-embedding.json', 'utf8'));

for (const text of sentences) {
  const q = expandText(text).expanded;
  const lex = matchAsset({ text: q }, cat.items);
  let pick = lex && lex.score >= 3 ? lex.item : null;
  let src = pick ? `lex ${lex!.score}` : '';
  if (!pick) {
    const sem = semanticMatch((await embed([q]))[0], cat.items, cache, { text: q, minCos: 0.35 });
    if (sem) { pick = sem.item; src = `sem ${sem.cos.toFixed(3)}`; }
    else if (lex && lex.score > 0) { pick = lex.item; src = `weak ${lex.score}`; }
  }
  console.log(`${text}`);
  console.log(`  → ${pick ? `${pick.topics.slice(0, 4).join('/')}  [${src}]` : '无匹配'}`);
}
