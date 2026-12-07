/** B-roll 候选：按语义排序，提供缩略图与“应用到 t_bg 背景层”。 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadCatalog } from '../assets/catalog.js';
import { embed } from '../assets/embed.js';
import { buildEmbeddings, semanticRank, type EmbeddingCache } from '../assets/semantic.js';
import { expandText } from '../assets/synonyms.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const CACHE = join(ROOT, 'build/broll-embedding.json');
const THUMBS = join(ROOT, 'build/broll-thumbs');

export function ensureCandidateStill(item: { id: string; localPath?: string }): { src: string; file: string } | null {
  if (!item?.localPath || !existsSync(item.localPath)) return null;
  const safe = item.id.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const out = join(THUMBS, `${safe}-still.jpg`);
  if (!existsSync(out)) {
    try {
      execFileSync(FFMPEG, ['-y', '-v', 'error', '-ss', '1', '-i', item.localPath, '-vf', 'scale=1080:-2', '-frames:v', '1', '-q:v', '3', out], { timeout: 30_000 });
    } catch { return null; }
  }
  return existsSync(out) ? { src: `build/broll-thumbs/${safe}-still.jpg`, file: out } : null;
}

export function ensureCandidateThumb(item: { id: string; localPath?: string }): string | null {
  if (!item?.localPath || !existsSync(item.localPath)) return null;
  mkdirSync(THUMBS, { recursive: true });
  const safe = item.id.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const thumb = join(THUMBS, `${safe}.jpg`);
  if (!existsSync(thumb)) {
    try {
      execFileSync(FFMPEG, ['-y', '-v', 'error', '-ss', '1', '-i', item.localPath, '-vf', 'scale=360:-2', '-frames:v', '1', '-q:v', '5', thumb], { timeout: 30_000 });
    } catch { return null; }
  }
  return existsSync(thumb) ? thumb : null;
}



export type Candidate = { id: string; topics: string[]; description: string; score: number; cos: number; thumb: string; preview: string; reasons: string[] };

const GENERIC = new Set(['人物','特写','室内','户外','背景','竖屏','横屏','氛围','光线','镜头','画面','视频','生活','日常','白纸','手','木桌','桌面']);

export async function brollCandidates(text: string, limit = 3): Promise<Candidate[]> {
  const cat = await loadCatalog();
  let cache: EmbeddingCache;
  if (existsSync(CACHE)) cache = JSON.parse(readFileSync(CACHE, 'utf8'));
  else cache = await buildEmbeddings(cat.items);
  const q = (await embed([expandText(text).expanded]))[0];
  const hits = semanticRank(q, cat.items, cache, { text: expandText(text).expanded, wantPortrait: true, minCos: 0.25, topK: Math.max(10, limit) })
    .map((h) => {
      const specific = h.item.topics.filter((t) => !GENERIC.has(t));
      const bonus = Math.min(0.10, specific.length * 0.02);
      return { ...h, score: h.score + bonus, reasons: [...h.reasons, `specific:${specific.length}`] };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  mkdirSync(THUMBS, { recursive: true });
  return hits.map((h) => {
    ensureCandidateThumb(h.item);
    return { id: h.item.id, topics: h.item.topics, description: h.item.description, score: h.score, cos: h.cos, thumb: `/api/broll/thumb/${encodeURIComponent(h.item.id)}`, preview: `/api/broll/preview/${encodeURIComponent(h.item.id)}`, reasons: h.reasons };
  });
}

export function thumbFile(id: string): string | null {
  const safe = id.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const f = join(THUMBS, `${safe}.jpg`);
  return existsSync(f) ? f : null;
}
