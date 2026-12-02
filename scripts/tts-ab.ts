#!/usr/bin/env tsx
/**
 * TTS A/B 试听（2026-12-03）
 *
 * 同一段文案，生成多个引擎/音色的样音，落到 docs/reports/tts-ab/。
 * 用法：tsx scripts/tts-ab.ts
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'docs/reports/tts-ab');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const FFPROBE = join(ROOT, 'bin/ffprobe');
const KEY = (readFileSync(join(ROOT, '.env.local'), 'utf8').match(/^API_KEY=(.+)$/m) ?? [])[1]?.trim();
if (!KEY) throw new Error('缺少 .env.local 的 API_KEY');

const TEXT =
  '很多老板以为，生意不好是因为位置差。其实真正的成本，藏在你没算过的地方。今天用三分钟，把这笔账算清楚。';

type Variant = { id: string; label: string; model: string; voice: string; endpoint: 'multimodal' | 'speech' };

const VARIANTS: Variant[] = [
  { id: 'qwen-cherry', label: 'Qwen3-TTS Flash · Cherry（女）', model: 'qwen3-tts-flash', voice: 'Cherry', endpoint: 'multimodal' },
  { id: 'qwen-serena', label: 'Qwen3-TTS Flash · Serena（女）', model: 'qwen3-tts-flash', voice: 'Serena', endpoint: 'multimodal' },
  { id: 'qwen-ethan', label: 'Qwen3-TTS Flash · Ethan（男）', model: 'qwen3-tts-flash', voice: 'Ethan', endpoint: 'multimodal' },
  { id: 'cv-longanyang', label: 'CosyVoice v3-flash · longanyang（男）', model: 'cosyvoice-v3-flash', voice: 'longanyang', endpoint: 'speech' },
  { id: 'cv-longxiaochun', label: 'CosyVoice v3-flash · longxiaochun_v3（女）', model: 'cosyvoice-v3-flash', voice: 'longxiaochun_v3', endpoint: 'speech' },
];

const URL_MULTI = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';
const URL_SPEECH = 'https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer';

async function synth(v: Variant): Promise<{ url: string; chars: number }> {
  const body =
    v.endpoint === 'multimodal'
      ? { model: v.model, input: { text: TEXT, voice: v.voice } }
      : { model: v.model, input: { text: TEXT, voice: v.voice, format: 'wav', sample_rate: 24000 } };
  const r = await fetch(v.endpoint === 'multimodal' ? URL_MULTI : URL_SPEECH, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j: any = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${j?.code ?? ''} ${j?.message ?? ''}`.slice(0, 160));
  const audio = j.output?.audio;
  if (!audio?.url) throw new Error(`无音频 URL：${JSON.stringify(j).slice(0, 200)}`);
  return { url: audio.url, chars: j.usage?.characters ?? TEXT.length };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const rows: string[] = ['文件,引擎/音色,时长(s),大小(KB),字符数'];
  const files: string[] = [];

  for (const v of VARIANTS) {
    try {
      const { url, chars } = await synth(v);
      const bin = await (await fetch(url)).arrayBuffer();
      const file = join(OUT, `${v.id}.wav`);
      writeFileSync(file, Buffer.from(bin));
      const dur = Number(
        execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' }).trim(),
      );
      const kb = (bin.byteLength / 1024).toFixed(0);
      console.log(`✓ ${v.label}  ${dur.toFixed(2)}s  ${kb}KB`);
      rows.push(`${v.id}.wav,"${v.label}",${dur.toFixed(2)},${kb},${chars}`);
      files.push(file);
    } catch (e: any) {
      console.log(`✗ ${v.label}  ${e.message}`);
      rows.push(`${v.id}.wav,"${v.label}",ERR,,`);
    }
  }

  writeFileSync(join(OUT, 'index.csv'), rows.join('\n'));
  // 简单的试听页
  const html = `<meta charset="utf-8"><title>TTS A/B</title>
<style>body{background:#0b0e12;color:#e6edf3;font-family:system-ui;padding:24px;max-width:760px}h2{color:#e8a33d;font-size:16px}.row{margin:14px 0;padding:12px;background:#12161c;border:1px solid #242b34;border-radius:8px}audio{width:100%;margin-top:6px}.meta{color:#8b949e;font-size:12px}</style>
<h2>TTS A/B · 同一段文案</h2>
<p class="meta">${TEXT}</p>
${VARIANTS.map((v, i) => `<div class="row"><div>${v.label}</div><audio controls src="${v.id}.wav"></audio></div>`).join('')}`;
  writeFileSync(join(OUT, 'index.html'), html);
  console.log(`\n输出目录：${OUT}`);
}

main().catch((e) => {
  console.error('TTS AB FAILED:', e?.message ?? e);
  process.exit(1);
});
