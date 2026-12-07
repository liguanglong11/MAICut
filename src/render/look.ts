/**
 * P7 受限 Look / 蒙版（渲染与导出共用纯函数）
 *
 * Look：曝光 EV → CSS brightness(2^EV)，再 contrast/saturate。
 *       卡片类镜型不吃 project.look（保持品牌色）；item.filter 优先。
 * Mask：矩形/椭圆，归一化坐标；硬边用 clip-path，羽化/反转用 mask-image。
 */
import type { DocumentT, LookT, MaskT } from '../schema/document.js';

export const LOOK_KINDS = new Set(['talking', 'pip', 'broll', 'still_kenburns']);
export type StyleMap = Record<string, string | number>;

/** item.filter 优先；否则素材类镜型吃 project.look */
export function resolveLook(doc: DocumentT, item: any): LookT | null {
  if (item?.filter) return item.filter as LookT;
  if (doc.project?.look && (LOOK_KINDS.has(String(item?.kind)) || item?.type === 'video' || item?.type === 'image')) {
    return doc.project.look as LookT;
  }
  return null;
}


const LUT_TINT: Record<string, string> = {
  clean: 'saturate(1.02)',
  cinematic: 'sepia(0.12) contrast(1.04)',
  warm: 'sepia(0.18) saturate(1.06)',
  cool: 'hue-rotate(8deg) saturate(0.95)',
  film: 'sepia(0.2) contrast(1.06) saturate(0.85)',
};

export function hasLook(look?: LookT | null): boolean {
  if (!look) return false;
  return !!look.lut || Math.abs(Number(look.exposure ?? 0)) > 1e-6 || Math.abs(Number(look.contrast ?? 1) - 1) > 1e-6 || Math.abs(Number(look.saturation ?? 1) - 1) > 1e-6;
}

/** 与预览 CSS 一致的滤镜串（LUT 无法用 CSS 表示，只进导出烘焙） */
export function filterCss(look?: LookT | null): string | undefined {
  if (!look || !hasLook(look)) return undefined;
  const parts: string[] = [];
  const ev = Number(look.exposure ?? 0);
  if (Math.abs(ev) > 1e-6) parts.push(`brightness(${(2 ** ev).toFixed(3)})`);
  const c = Number(look.contrast ?? 1);
  if (Math.abs(c - 1) > 1e-6) parts.push(`contrast(${c.toFixed(3)})`);
  const s = Number(look.saturation ?? 1);
  if (Math.abs(s - 1) > 1e-6) parts.push(`saturate(${s.toFixed(3)})`);
  const tint = LUT_TINT[String(look.lut ?? '')];
  if (tint) parts.push(tint);
  return parts.length ? parts.join(' ') : undefined;
}

/** 蒙版 → CSS（不依赖 React）；硬边 clip-path，羽化/反转 mask-image */
export function maskStyle(mask?: MaskT | null): StyleMap {
  if (!mask) return {};
  const { shape, x, y, w, h, featherPct, invert } = mask;
  const f = Math.max(0, Math.min(0.5, Number(featherPct) || 0));
  const cx = (x + w / 2) * 100;
  const cy = (y + h / 2) * 100;
  if (!f && !invert) {
    return {
      clipPath: shape === 'ellipse'
        ? `ellipse(${(w / 2) * 100}% ${(h / 2) * 100}% at ${cx}% ${cy}%)`
        : `inset(${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%)`,
    };
  }
  if (shape === 'ellipse') {
    const gradient = invert
      ? `radial-gradient(ellipse ${(w / 2) * 100}% ${(h / 2) * 100}% at ${cx}% ${cy}%, transparent ${(1 - f) * 100}%, #000 100%)`
      : `radial-gradient(ellipse ${(w / 2) * 100}% ${(h / 2) * 100}% at ${cx}% ${cy}%, #000 ${(1 - f) * 100}%, transparent 100%)`;
    return { maskImage: gradient, maskRepeat: 'no-repeat' };
  }
  const x0 = Math.max(0, x - f) * 100;
  const x1 = Math.min(1, x + w + f) * 100;
  const y0 = Math.max(0, y - f) * 100;
  const y1 = Math.min(1, y + h + f) * 100;
  if (invert) {
    const gx = `linear-gradient(to right, #000 0 ${x0}%, transparent ${x * 100}%, transparent ${(x + w) * 100}%, #000 ${x1}% 100%)`;
    const gy = `linear-gradient(to bottom, #000 0 ${y0}%, transparent ${y * 100}%, transparent ${(y + h) * 100}%, #000 ${y1}% 100%)`;
    return { maskImage: `${gx}, ${gy}`, maskComposite: 'intersect', WebkitMaskComposite: 'source-in', maskRepeat: 'no-repeat' };
  }
  const gx = `linear-gradient(to right, transparent ${x * 100}%, #000 ${(x + f) * 100}%, #000 ${(x + w - f) * 100}%, transparent ${(x + w) * 100}%)`;
  const gy = `linear-gradient(to bottom, transparent ${y * 100}%, #000 ${(y + f) * 100}%, #000 ${(y + h - f) * 100}%, transparent ${(y + h) * 100}%)`;
  return { maskImage: `${gx}, ${gy}`, maskComposite: 'intersect', WebkitMaskComposite: 'source-in', maskRepeat: 'no-repeat' };
}
