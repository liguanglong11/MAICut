/** 自动转场编排：只在有意义的切点加，不铺满每个硬切。 */
import type { DocumentT } from '../schema/document.js';
import { setTransition } from './transition.js';

export type TransitionProposal = { shotId: string; from: number; prevKind: string; kind: string; type: string; dur: number; reason: string };

export function planAutoTransitions(doc: DocumentT, opts: { style?: 'soft' | 'dynamic'; max?: number; minGapSec?: number } = {}): { doc: DocumentT; proposals: TransitionProposal[] } {
  let d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps || 30;
  const max = Math.max(1, Math.min(12, opts.max ?? 8));
  const minGap = (opts.minGapSec ?? 3) * fps;
  const style = opts.style === 'dynamic' ? 'dynamic' : 'soft';
  // 清掉旧自动转场
  for (const it of d.items as any[]) if (it.type === 'composite') delete it.transitionIn;
  const shots = (d.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const proposals: TransitionProposal[] = [];
  let lastAt = -Infinity;
  for (let i = 1; i < shots.length && proposals.length < max; i++) {
    const prev = shots[i - 1], cur = shots[i];
    const changedKind = prev.kind !== cur.kind;
    const gapOk = cur.from - lastAt >= minGap;
    if (!changedKind && !gapOk) continue;
    if (cur.from - lastAt < minGap) continue;
    const type = changedKind
      ? (['broll', 'still_kenburns', 'pip'].includes(String(cur.kind)) || ['broll', 'still_kenburns'].includes(String(prev.kind)) ? 'fade' : style === 'dynamic' ? 'slideLeft' : 'fade')
      : style === 'dynamic' ? 'wipeLeft' : 'fade';
    const r = setTransition(d, cur.id, type, changedKind ? 0.35 : 0.25);
    d = r.doc;
    const item = (d.items as any[]).find((x) => x.id === cur.id);
    proposals.push({ shotId: cur.id, from: cur.from, prevKind: prev.kind, kind: cur.kind, type, dur: item?.transitionIn?.dur ?? 0.25, reason: changedKind ? '镜型变化' : '段落间隔' });
    lastAt = cur.from;
  }
  return { doc: d as DocumentT, proposals };
}
