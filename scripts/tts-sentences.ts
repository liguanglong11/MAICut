#!/usr/bin/env tsx
/**
 * 逐句配音（P1-7 起点）
 *
 * 输入：words.json（有词级时间）或纯文本；输出：每句一个 wav + 实测时长 JSON。
 *
 * 用法：
 *   tsx scripts/tts-sentences.ts --words docs/samples/words.sample.json --out build/vo --voice Cherry
 *   tsx scripts/tts-sentences.ts --text-file script.txt --out build/vo
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { splitSentences } from '../src/ingest/sentences.js';
import { synthesize, TTS_VOICES } from '../src/tts/qwen.js';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

/** 纯文本按标点切句（无词级时间时的兜底） */
function splitText(text: string): string[] {
  const parts = text
    .replace(/\s+/g, '')
    .split(/(?<=[。！？；!?;])/)
    .map((s) => s.trim())
    .filter(Boolean);
  // 过长的句子再按逗号切一次（每句 ≤ 28 字）
  const out: string[] = [];
  for (const p of parts) {
    if (p.length <= 28) out.push(p);
    else {
      let buf = '';
      for (const c of p) {
        buf += c;
        if ('，,、'.includes(c) && buf.length >= 12) {
          out.push(buf);
          buf = '';
        }
      }
      if (buf.trim()) out.push(buf);
    }
  }
  return out;
}

async function main() {
  const voice = arg('voice') ?? 'Cherry';
  if (!(TTS_VOICES as readonly string[]).includes(voice)) {
    console.warn(`⚠ 音色 ${voice} 不在常用列表（${TTS_VOICES.join('/')}），仍尝试合成`);
  }
  const outDir = resolve(arg('out') ?? 'build/vo');
  mkdirSync(outDir, { recursive: true });

  let texts: string[] = [];
  const wordsPath = arg('words');
  const textPath = arg('text-file');
  if (wordsPath) {
    const raw = JSON.parse(readFileSync(resolve(wordsPath), 'utf8'));
    const words = Array.isArray(raw) ? raw : raw.words;
    texts = splitSentences(words, { maxChars: Number(arg('maxChars', '24')) }).map((s) => s.text);
  } else if (textPath) {
    texts = splitText(readFileSync(resolve(textPath), 'utf8'));
  } else {
    throw new Error('需要 --words 或 --text-file');
  }
  if (!texts.length) throw new Error('没有可合成的句子');

  const rows: any[] = [];
  let total = 0;
  for (let i = 0; i < texts.length; i++) {
    const file = join(outDir, `s${String(i + 1).padStart(2, '0')}.wav`);
    const r = await synthesize(texts[i], file, { voice });
    total += r.durationSec;
    rows.push({ index: i + 1, text: texts[i], file, durationSec: +r.durationSec.toFixed(3), chars: r.chars });
    console.log(`✓ ${String(i + 1).padStart(2)}  ${r.durationSec.toFixed(2)}s  ${texts[i]}`);
  }

  const manifest = { voice, model: 'qwen3-tts-flash', totalSec: +total.toFixed(3), items: rows };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\n共 ${rows.length} 句 / ${total.toFixed(2)}s → ${join(outDir, 'manifest.json')}`);
}

main().catch((e) => {
  console.error('TTS FAILED:', e?.message ?? e);
  process.exit(1);
});
