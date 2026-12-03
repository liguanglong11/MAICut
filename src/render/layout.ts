/**
 * 版式计算（纯函数，便于测试 9:16 / 16:9 两种画幅）
 *
 * 单位约定：视觉尺寸相对「短边 S」。
 * 横屏时画面更宽，同样字号的视觉占比更小，所以卡文略放大；
 * 字幕保持 0.06S（两种画幅一致），底部安全区 0.14H。
 */

export type Dims = { width: number; height: number };

export const shortSide = (d: Dims) => Math.min(d.width, d.height);
export const isLandscape = (d: Dims) => d.width > d.height;

/** 卡文字号：按行数分档，横屏整体放大一档 */
export function cardFontSize(lines: number, d: Dims): number {
  const S = shortSide(d);
  const land = isLandscape(d);
  if (lines >= 3) return S * (land ? 0.10 : 0.085);
  if (lines === 2) return S * (land ? 0.125 : 0.105);
  return S * (land ? 0.155 : 0.13);
}

/** 字幕字号与底部安全区 */
export function captionMetrics(d: Dims): { size: number; bottom: number } {
  return { size: shortSide(d) * 0.06, bottom: d.height * 0.14 };
}
