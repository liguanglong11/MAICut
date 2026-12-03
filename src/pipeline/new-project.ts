/**
 * 新建项目：文案 → 逐句配音 → 规则排镜 → 文档
 *
 * 一步完成「选画幅 → 输入文案 → 生成初稿」。
 * TTS 可注入（测试用 stub），默认走 qwen3-tts-flash。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createDoc, type Entry } from '../server/store.js';
import { planDocument } from '../plan/director.js';
import { synthesize, type TtsOptions } from '../tts/qwen.js';
import { putAsset } from '../assets/store.js';
import { readdirSync } from 'node:fs';
import { dataRoot } from '../assets/store.js';
import { validateDocument } from '../schema/document.js';

export type NewProjectInput = {
  aspect: '9:16' | '16:9';
  script: string;
  voice?: string;
  fps?: number;
  /** cards=规则卡片（默认）；talking=全屏口播；pip=画中画口播 */
  style?: 'cards' | 'talking' | 'pip';
};

export type TtsFn = (text: string, outFile: string, opts: TtsOptions) => Promise<{ file: string; durationSec: number; chars: number }>;

const splitScript = (text: string): string[] => {
  const parts = text
    .replace(/\s+/g, '')
    .split(/(?<=[。！？；!?;])/)
    .map((s) => s.trim())
    .filter(Boolean);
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
};

export async function createProject(input: NewProjectInput, deps: { tts?: TtsFn } = {}): Promise<{ entry: Entry; sentences: string[] }> {
  const script = String(input.script ?? '').trim();
  if (!script) throw new Error('文案不能为空');
  const texts = splitScript(script);
  if (!texts.length) throw new Error('没有可用的句子');

  const aspect = input.aspect === '16:9' ? '16:9' : '9:16';
  const fps = input.fps ?? 30;
  const width = aspect === '16:9' ? 1920 : 1080;
  const height = aspect === '16:9' ? 1080 : 1920;
  const voice = input.voice ?? 'Cherry';
  const tts = deps.tts ?? (async (t, f, o) => synthesize(t, f, o));

  const tmpDir = join('build', `vo-${Date.now()}`);
  mkdirSync(tmpDir, { recursive: true });
  const clips: Array<{ src: string; durationSec: number }> = [];

  try {
    for (let i = 0; i < texts.length; i++) {
      const out = join(tmpDir, `s${String(i + 1).padStart(2, '0')}.wav`);
      const r = await tts(texts[i], out, { voice });
      const put = putAsset(readFileSync(out), 'vo', 'wav');
      clips.push({ src: put.src, durationSec: r.durationSec });
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  let t = 0;
  const sentences = texts.map((text, i) => {
    const from = +t.toFixed(3);
    const to = +(t + clips[i].durationSec).toFixed(3);
    t = to;
    return { text, from, to, words: [{ w: text, from, to }] };
  });

  const style = input.style ?? 'cards';
  let d: any;
  if (style === 'cards') {
    d = planDocument(sentences as any, { fps, width, height, aspect }).doc;
  } else {
    const videoDir = join(dataRoot(), 'assets/video');
    const stillDir = join(dataRoot(), 'assets/still');
    const videos = existsSync(videoDir) ? readdirSync(videoDir).filter((f) => /\.mp4$/.test(f)) : [];
    const stills = existsSync(stillDir) ? readdirSync(stillDir).filter((f) => /\.(jpg|png)$/.test(f)) : [];
    if (!videos.length) throw new Error('没有口播视频素材（data/assets/video）');

    const items: any[] = [];
    const caps: any[] = [];
    let from = 0;
    sentences.forEach((s, i) => {
      const dur = Math.max(1, Math.round((s.to - s.from) * fps));
      const src = `assets/video/${videos[i % videos.length]}`;
      const params =
        style === 'talking'
          ? { src, fit: 'cover', dim: 0.12 }
          : { src, bg: stills.length ? `assets/still/${stills[i % stills.length]}` : undefined, corner: 'br', size: 0.3, radius: 999, dim: 0.3 };
      items.push({ id: `s${i + 1}`, type: 'composite', track: 't_video', from, durationInFrames: dur, kind: style, params, ...(i > 0 ? {} : {}) });
      caps.push({
        id: `cap${i + 1}`, type: 'caption', track: 't_sub', from, durationInFrames: dur,
        cues: [{ from: 0, to: +(dur / fps).toFixed(3), text: s.text }],
      });
      from += dur;
    });
    d = {
      version: '1.0',
      source: { type: 'script' },
      project: { aspect, width, height, fps },
      tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
      assets: {},
      items: [...items, ...caps],
    };
  }

  const assets: Record<string, any> = {};
  const audioItems: any[] = [];
  let cursor = 0;
  clips.forEach((c, i) => {
    const name = `vo${i + 1}`;
    assets[name] = {
      id: name,
      hash: createHash('sha1').update(c.src).digest('hex').slice(0, 16),
      type: 'audio',
      durationSec: c.durationSec,
      url: c.src,
      provenance: { source: 'ai-gen', aiGenerated: true, model: 'qwen3-tts-flash' },
    };
    const frames = Math.max(1, Math.round(c.durationSec * fps));
    audioItems.push({ id: `vo${i + 1}`, type: 'audio', track: 't_voice', from: cursor, durationInFrames: frames, assetId: name, src: c.src, volume: 1 });
    cursor += frames;
  });
  d.assets = { ...(d.assets ?? {}), ...assets };
  d.items = [...(d.items ?? []), ...audioItems];
  if (!d.tracks.find((x: any) => x.id === 't_voice')) d.tracks.push({ id: 't_voice', type: 'audio', z: 0 });
  validateDocument(d);

  const entry = createDoc(d);
  return { entry, sentences: texts };
}
