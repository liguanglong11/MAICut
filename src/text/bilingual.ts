/**
 * 按句切换双语（caption cue 级）
 */
import type { DocumentT } from '../schema/document.js';

export function setCueBilingual(doc: DocumentT, captionId: string, cueIndex: number, bilingual: boolean): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const it = (d.items as any[]).find((i) => i.id === captionId && i.type === 'caption');
  if (!it) throw new Error(`找不到字幕 ${captionId}`);
  if (!it.cues[cueIndex]) throw new Error(`字幕 ${captionId} 没有第 ${cueIndex + 1} 句`);
  it.cues[cueIndex].bilingual = !!bilingual;
  return { doc: d, changed: [captionId] };
}

export type BiMode = 'all' | 'none' | 'titles' | 'first';

/** 批量设置双语：全部 / 全关 / 仅标题镜 / 每条字幕首句 */
export function setBilingualBatch(doc: DocumentT, mode: BiMode): { doc: DocumentT; changed: string[]; count: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const shots = (d.items as any[]).filter((i) => i.type === 'composite');
  const titleKinds = new Set(['title', 'bignews']);
  let count = 0;
  for (const it of d.items as any[]) {
    if (it.type !== 'caption') continue;
    const shot = shots.find((sh) => sh.from <= it.from && it.from < sh.from + sh.durationInFrames);
    const isTitle = !!shot && titleKinds.has(String(shot.kind));
    it.cues = (it.cues ?? []).map((c: any, idx: number) => {
      const on = mode === 'all' ? true : mode === 'none' ? false : mode === 'titles' ? isTitle : idx === 0;
      c.bilingual = on;
      if (on) count += 1;
      return c;
    });
  }
  return { doc: d as DocumentT, changed: d.items.filter((i: any) => i.type === 'caption').map((i: any) => i.id), count };
}

/** 找与某镜头起点重叠的字幕句（用于按选中镜头切换） */
export function findCueAt(doc: DocumentT, frame: number): { captionId: string; cueIndex: number; bilingual: boolean } | null {
  const fps = doc.project.fps;
  for (const it of doc.items as any[]) {
    if (it.type !== 'caption') continue;
    if (frame < it.from || frame >= it.from + it.durationInFrames) continue;
    for (let i = 0; i < (it.cues ?? []).length; i++) {
      const t = (frame - it.from) / fps;
      const c = it.cues[i];
      if (t >= c.from && t < c.to) return { captionId: it.id, cueIndex: i, bilingual: c.bilingual !== false };
    }
  }
  return null;
}
