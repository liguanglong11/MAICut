/**
 * 按句样式预设：标题句更大、高亮；正文小一点
 */
import type { DocumentT } from '../schema/document.js';

export type SentenceStylePreset = 'title-accent' | 'reset';

const TITLE_KINDS = new Set(['title', 'bignews']);

export function applySentenceStyles(doc: DocumentT, preset: SentenceStylePreset = 'title-accent'): { doc: DocumentT; changed: string[]; count: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const shots = (d.items as any[]).filter((i) => i.type === 'composite');
  let count = 0;
  for (const it of d.items as any[]) {
    if (it.type !== 'caption') continue;
    const shot = shots.find((sh) => sh.from <= it.from && it.from < sh.from + sh.durationInFrames);
    const isTitle = !!shot && TITLE_KINDS.has(String(shot.kind));
    it.cues = (it.cues ?? []).map((c: any) => {
      if (preset === 'reset') {
        delete c.style;
        return c;
      }
      c.style = isTitle
        ? { sizePct: 0.095, color: '#3DFF7C', strokePct: 0.004, bgOpacity: 0.35 }
        : { sizePct: 0.055, color: '#FFFFFF', bgOpacity: 0.45 };
      count += 1;
      return c;
    });
  }
  return { doc: d, changed: d.items.filter((i: any) => i.type === 'caption').map((i: any) => i.id), count };
}
