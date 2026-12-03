/**
 * 关键词高亮：从字幕句里挑出要变色的词
 */
import type { DocumentT } from '../schema/document.js';

const NUM_RE = /[0-9]+(?:[.,][0-9]+)?[%％]?|[零一二三四五六七八九十百千万亿两]*[十百千万亿][零一二三四五六七八九十百千万亿两]*/g;

export function extractNumbers(text: string): string[] {
  const out = new Set<string>();
  for (const m of String(text).matchAll(NUM_RE)) out.add(m[0]);
  return [...out];
}

export type HighlightMode = 'numbers' | 'reset';

export function applyHighlights(doc: DocumentT, mode: HighlightMode = 'numbers'): { doc: DocumentT; changed: string[]; count: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  let count = 0;
  for (const it of d.items as any[]) {
    if (it.type !== 'caption') continue;
    for (const c of it.cues ?? []) {
      if (mode === 'reset') {
        delete c.highlights;
        continue;
      }
      const hits = extractNumbers(c.text);
      if (hits.length) {
        c.highlights = hits;
        count += 1;
      } else {
        delete c.highlights;
      }
    }
  }
  return { doc: d, changed: d.items.filter((i: any) => i.type === 'caption').map((i: any) => i.id), count };
}
