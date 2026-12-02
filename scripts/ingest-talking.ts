#!/usr/bin/env tsx
/**
 * 口播词时间 → document（P1-2）
 *
 * 用法：
 *   tsx scripts/ingest-talking.ts --words words.json --out doc.json
 *   tsx scripts/ingest-talking.ts --words words.json --post http://127.0.0.1:8902
 *
 * words.json 两种格式都接受：
 *   [{ "w": "第", "from": 0, "to": 0.18 }, ...]
 *   或 { "words": [...] , "durationSec": 12 }
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildTalkingDocument } from '../src/ingest/talking.js';
import { validateDocument } from '../src/schema/document.js';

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

  const fps = Number(arg('fps', '30'));
  const width = Number(arg('width', '1080'));
  const height = Number(arg('height', '1920'));
  const durationSec = Number(arg('duration') ?? raw.durationSec ?? Number(words[words.length - 1].to) + 0.5);

  const doc = buildTalkingDocument(words, {
    durationSec,
    width,
    height,
    fps,
    aspect: arg('aspect') as any,
    assetId: arg('assetId', 'src'),
    assetPath: arg('assetPath', wordsPath),
  });
  validateDocument(doc);

  const items = doc.items as any[];
  const video = items.filter((i) => i.type === 'video');
  const caps = items.filter((i) => i.type === 'caption');
  console.log(`句子 ${video.length} 个 / 镜头 ${video.length} / 字幕 ${caps.length}`);
  console.log(`总时长 ${(video.reduce((a, i) => a + i.durationInFrames, 0) / fps).toFixed(2)}s`);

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
    const j = await r.json();
    console.log(`POST ${post} -> ${r.status}`, JSON.stringify(j).slice(0, 160));
    if (!r.ok) process.exit(1);
  }
}

main().catch((e) => {
  console.error('INGEST FAILED:', e?.message ?? e);
  process.exit(1);
});
