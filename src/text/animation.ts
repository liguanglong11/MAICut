/**
 * 字幕入场/退场动画（渲染层 + 剪映）
 */
import type { DocumentT } from '../schema/document.js';

export type InAnim = 'none' | 'fade' | 'slideUp' | 'slideDown' | 'pop';
export type OutAnim = 'none' | 'fade';

export function applyCaptionAnimation(doc: DocumentT, inAnim: InAnim = 'fade', outAnim: OutAnim = 'fade'): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const changed: string[] = [];
  for (const it of d.items as any[]) {
    if (it.type !== 'caption') continue;
    it.inAnim = inAnim;
    it.outAnim = outAnim;
    changed.push(it.id);
  }
  return { doc: d as DocumentT, changed };
}
