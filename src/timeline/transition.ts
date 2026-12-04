/**
 * 入场转场设置
 *
 * 约束来自 schema：dur ≤ 0.5 × 较短相邻镜；超过就自动夹到上限。
 * 只改 transitionIn，不动时间轴长度与音频（所以音画仍同步）。
 */
import type { DocumentT } from '../schema/document.js';

export const TRANSITION_TYPES = [
  'none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight',
  'wipeLeft', 'wipeRight', 'wipeUp', 'wipeDown', 'flip', 'clockWipe',
  'iris', 'zoomIn', 'zoomOut', 'zoomBlur', 'glitch', 'pixelize', 'circleWipe',
  'pinwheel', 'burn', 'ripple', 'bookFlip', 'crossWarp', 'swap',
] as const;

export type TransitionType = (typeof TRANSITION_TYPES)[number];

export function setTransition(doc: DocumentT, itemId: string, type: string, durSec = 0.4): { doc: DocumentT; changed: string[]; dur: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  if (!TRANSITION_TYPES.includes(type as any)) throw new Error(`未知转场类型：${type}`);
  const it = (d.items as any[]).find((i) => i.id === itemId);
  if (!it) throw new Error(`找不到 item ${itemId}`);
  if (it.type !== 'composite') throw new Error('转场只能加在 composite 镜头');

  if (type === 'none') {
    delete it.transitionIn;
    return { doc: d, changed: [it.id], dur: 0 };
  }

  const fps = d.project.fps;
  const same = (d.items as any[]).filter((i) => i.track === it.track).sort((a, b) => a.from - b.from);
  const idx = same.findIndex((i) => i.id === it.id);
  const prev = same[idx - 1];
  const cap = prev ? (Math.min(prev.durationInFrames, it.durationInFrames) / fps) * 0.5 : it.durationInFrames / fps / 2;
  const dur = Math.max(0.05, Math.min(Number(durSec) || 0.4, 1.5, cap));
  it.transitionIn = { type, dur: +dur.toFixed(2) };
  return { doc: d, changed: [it.id], dur: it.transitionIn.dur };
}
