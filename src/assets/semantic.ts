/**
 * 语义匹配（embedding + 规则加权）
 *
 * 与词面匹配的区别：句子「执行路径」和素材「键盘/电脑/办公」没有共同字，
 * 但向量空间里接近，能匹配上。
 *
 * 得分 = cosine（主）+ 词面重合（辅）+ 竖屏/未用过的微调
 * 阈值以下返回 null，交给角色兜底（保持确定性下限）。
 */
import type { CatalogItem } from './catalog.js';
import { embed, EMBED_MODEL } from './embed.js';

export type EmbeddingCache = { model: string; dim: number; builtAt: string; items: Record<string, number[]> };

export function itemText(it: CatalogItem): string {
  return [it.topics.join(' '), it.description, it.scene ?? '', it.tone ?? '', it.motion ?? ''].filter(Boolean).join('；');
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export async function buildEmbeddings(items: CatalogItem[], model = EMBED_MODEL): Promise<EmbeddingCache> {
  const vectors = await embed(items.map(itemText), { model });
  const map: Record<string, number[]> = {};
  items.forEach((it, i) => {
    map[it.id] = vectors[i];
  });
  return { model, dim: vectors[0]?.length ?? 0, builtAt: new Date().toISOString(), items: map };
}

export type SemanticHit = { item: CatalogItem; score: number; cos: number; reasons: string[] };

export function semanticRank(
  queryVec: number[],
  items: CatalogItem[],
  cache: EmbeddingCache,
  opts: { text?: string; usedIds?: Set<string>; wantPortrait?: boolean; minCos?: number; topK?: number } = {},
): SemanticHit[] {
  const minCos = opts.minCos ?? 0.25;
  const text = opts.text ?? '';
  const ranked: SemanticHit[] = [];
  for (const it of items) {
    const v = cache.items[it.id];
    if (!v) continue;
    const cos = cosine(queryVec, v);
    if (cos < minCos) continue;
    const reasons: string[] = [`cos:${cos.toFixed(3)}`];
    let score = cos;
    for (const t of it.topics) {
      if (t.length >= 2 && text.includes(t)) { score += 0.12; reasons.push(`topic:${t}`); }
    }
    if (opts.wantPortrait && it.orientation === 'portrait') score += 0.02;
    if (opts.usedIds?.has(it.id)) score -= 0.25;
    ranked.push({ item: it, score, cos, reasons });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, opts.topK ?? 3);
}

export function semanticMatch(
  queryVec: number[],
  items: CatalogItem[],
  cache: EmbeddingCache,
  opts: { text?: string; usedIds?: Set<string>; wantPortrait?: boolean; minCos?: number; topK?: number } = {},
): SemanticHit | null {
  const minCos = opts.minCos ?? 0.40;
  const text = opts.text ?? '';
  const ranked: SemanticHit[] = [];

  for (const it of items) {
    const v = cache.items[it.id];
    if (!v) continue;
    const cos = cosine(queryVec, v);
    const reasons: string[] = [`cos:${cos.toFixed(3)}`];
    let score = cos;

    // 词面重合作为加分项（相同题材双保险）
    for (const t of it.topics) {
      if (t.length >= 2 && text.includes(t)) {
        score += 0.12;
        reasons.push(`topic:${t}`);
      }
    }
    if (opts.wantPortrait && it.orientation === 'portrait') score += 0.02;
    if (opts.usedIds?.has(it.id)) score -= 0.25;

    ranked.push({ item: it, score, cos, reasons });
  }

  ranked.sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.cos < minCos) return null;
  return best;
}
