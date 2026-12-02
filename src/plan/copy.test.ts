import { describe, expect, it } from 'vitest';
import { cnToArabic, condense, overlapLength } from './copy.js';

describe('卡文提炼', () => {
  it('中文数字 → 阿拉伯，百分比归一', () => {
    expect(cnToArabic('百分之六十')).toBe('60%');
    expect(cnToArabic('二十八万')).toBe('28万');
  });

  it('含数字的句子 → 保留数字短语并截断', () => {
    const r = condense('房租占了总成本的百分之六十。');
    expect(r.short).toBe('房租占了总成本');
    expect(r.short.length).toBeLessThanOrEqual(8);
  });

  it('结论连接词之后优先', () => {
    expect(condense('说了半天，关键是选址。').short).toBe('选址');
  });

  it('取最后一个短句', () => {
    expect(condense('大家好，今天讲三个要点。').short).toBe('3个要点');
  });

  it('与字幕的重合长度可计算（R8 用）', () => {
    expect(overlapLength('讲3个要点', '大家好，今天讲三个要点。')).toBeLessThan(4);
    expect(overlapLength('房租占了总成本', '房租占了总成本的百分之六十')).toBeGreaterThanOrEqual(4);
  });

  it('长度上限生效', () => {
    const r = condense('这是一句非常非常长的话用来测试截断逻辑是否生效。', 6);
    expect(r.short.length).toBeLessThanOrEqual(6);
  });
});
