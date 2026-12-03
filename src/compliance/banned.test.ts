import { describe, expect, it } from 'vitest';
import { scanBanned, scanLines } from './banned.js';

describe('违规词检测', () => {
  it('绝对化用语 → block', () => {
    const r = scanBanned('这是全网最好的方案');
    expect(r.blocked).toBe(true);
    expect(r.hits.map((h) => h.word)).toContain('最好');
  });

  it('「第一步」是序数，不算违规', () => {
    expect(scanBanned('第一步先把成本算清楚').blocked).toBe(false);
  });

  it('句首「第一，」是序数，不算违规', () => {
    expect(scanBanned('第一，先看成本结构').blocked).toBe(false);
  });

  it('「第一先看」也是序数', () => {
    expect(scanBanned('第一先看房租占比').blocked).toBe(false);
  });

  it('「行业第一」算违规', () => {
    expect(scanBanned('我们是行业第一').blocked).toBe(true);
  });

  it('「最后」不是「最好」', () => {
    expect(scanBanned('最后再总结一下').blocked).toBe(false);
  });

  it('100% / 绝对 / 零风险 命中', () => {
    const r = scanBanned('100% 有效，绝对零风险');
    expect(r.blocked).toBe(true);
    const words = r.hits.map((h) => h.word);
    expect(words).toEqual(expect.arrayContaining(['100%', '绝对', '零风险']));
  });

  it('医疗承诺 → block', () => {
    expect(scanBanned('这个方子能根治失眠').blocked).toBe(true);
  });

  it('站外导流 → warn（不拦）', () => {
    const r = scanBanned('想要的加微信聊');
    expect(r.warned).toBe(true);
    expect(r.blocked).toBe(false);
  });

  it('重叠命中保留更长的一条', () => {
    const r = scanBanned('稳赚不赔');
    expect(r.hits.length).toBe(1);
    expect(r.hits[0].word).toBe('稳赚不赔');
  });

  it('逐句扫描带行号', () => {
    const rs = scanLines(['大家好', '我们是行业第一']);
    expect(rs[0].result.blocked).toBe(false);
    expect(rs[1].result.blocked).toBe(true);
  });
});
