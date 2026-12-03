import { describe, expect, it } from 'vitest';
import { captionMetrics, cardFontSize, isLandscape, shortSide } from './layout.js';

const portrait = { width: 1080, height: 1920 };
const landscape = { width: 1920, height: 1080 };

describe('版式计算', () => {
  it('短边取 min', () => {
    expect(shortSide(portrait)).toBe(1080);
    expect(shortSide(landscape)).toBe(1080);
    expect(isLandscape(landscape)).toBe(true);
  });

  it('竖屏单行卡文 = 0.13S（与改动前一致）', () => {
    expect(cardFontSize(1, portrait)).toBeCloseTo(140.4);
  });

  it('横屏单行卡文更大（0.155S）', () => {
    expect(cardFontSize(1, landscape)).toBeCloseTo(167.4);
  });

  it('行数越多字号越小', () => {
    expect(cardFontSize(3, landscape)).toBeLessThan(cardFontSize(2, landscape));
    expect(cardFontSize(2, landscape)).toBeLessThan(cardFontSize(1, landscape));
  });

  it('字幕字号两种画幅一致，底部安全区 14%', () => {
    expect(captionMetrics(portrait).size).toBeCloseTo(64.8);
    expect(captionMetrics(landscape).size).toBeCloseTo(64.8);
    expect(captionMetrics(portrait).bottom).toBeCloseTo(268.8);
    expect(captionMetrics(landscape).bottom).toBeCloseTo(151.2);
  });
});
