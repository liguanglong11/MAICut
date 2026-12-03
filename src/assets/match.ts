/**
 * 句子 → 素材匹配（规则版，先跑通；语义匹配后续接 embedding）
 *
 * 打分：
 *   - 句子包含 topic 词：+3/词（长词权重更高）
 *   - description 里的词出现在句子：+1/词
 *   - 场景/情绪/运动与句子关键词一致：+1
 *   - 竖屏优先（9:16 项目 +1）
 *   - 已用过的素材降权（避免相邻镜头重复）
 */
import type { CatalogItem } from './catalog.js';
import { expandText } from './synonyms.js';

export type MatchInput = { text: string; usedIds?: Set<string>; wantPortrait?: boolean };
export type MatchHit = { item: CatalogItem; score: number; reasons: string[] };

/** 中文二元组，避免分词依赖 */
function bigrams(s: string): Set<string> {
  const clean = s.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  const out = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) out.add(clean.slice(i, i + 2));
  return out;
}

export function matchAsset(input: MatchInput, items: CatalogItem[]): MatchHit | null {
  const syn = expandText(input.text);
  const queryText = syn.expanded;
  const textBg = bigrams(queryText);
  let best: MatchHit | null = null;

  for (const item of items) {
    const reasons: string[] = [];
    let score = 0;

    let synHits = 0;
    for (const t of item.topics) {
      if (t.length >= 2 && queryText.includes(t)) {
        const direct = input.text.includes(t);
        score += 3 + Math.min(2, t.length - 2);
        reasons.push(`${direct ? 'topic' : 'syn'}:${t}`);
        if (!direct && synHits < 3) { synHits += 1; score += 0.8; }
      }
    }

    const descBg = bigrams(item.description);
    let overlap = 0;
    for (const g of descBg) if (textBg.has(g)) overlap++;
    if (overlap) {
      score += Math.min(3, overlap);
      reasons.push(`desc×${overlap}`);
    }

    if (input.wantPortrait && item.orientation === 'portrait') {
      score += 1;
      reasons.push('portrait');
    }
    if (input.usedIds?.has(item.id)) score -= 4;
    if (item.durationSec < 2) score -= 1;

    if (!best || score > best.score) best = { item, score, reasons };
  }

  return best && best.score > 0 ? best : null;
}

/** 批量匹配（逐句），返回同长度的结果（可能含 null） */
export function matchAll(texts: string[], items: CatalogItem[], opts: { wantPortrait?: boolean } = {}): Array<MatchHit | null> {
  const used = new Set<string>();
  return texts.map((text) => {
    const hit = matchAsset({ text, usedIds: used, wantPortrait: opts.wantPortrait }, items);
    if (hit) used.add(hit.item.id);
    return hit;
  });
}

/**
 * 按时长过滤素材池：句子需要多长，就只留至少够长的素材。
 * 池子太小（< minPool）时退回全量，避免过度过滤导致无素材可选。
 */
export function filterByMinDuration(items: CatalogItem[], minSec: number, minPool = 5): CatalogItem[] {
  if (!(minSec > 0)) return items;
  const ok = items.filter((it) => it.durationSec >= minSec);
  return ok.length >= Math.min(minPool, items.length) ? ok : items;
}
