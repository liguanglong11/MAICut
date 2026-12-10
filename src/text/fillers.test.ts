import { describe, expect, it } from 'vitest';
import { stripFillerChars, stripFillers } from './fillers.js';
import type { Word } from '../ingest/types.js';

/** 造词：每字 0.2s，标点/停顿可调 */
function mk(parts: Array<[string, number?]>): Word[] {
  let t = 0;
  const out: Word[] = [];
  for (const [w, gap] of parts) {
    out.push({ w, from: +t.toFixed(3), to: +(t + 0.2).toFixed(3) });
    t += 0.2 + (gap ?? 0.03);
  }
  return out;
}

const text = (ws: Word[]) => ws.map((w) => w.w).join('');

describe('去气口（字幕层）', () => {
  it('句首单字气口被删，时间戳保留', () => {
    const ws = mk([['嗯', 0.3], ['大'], ['家'], ['好']]);
    const r = stripFillers(ws);
    expect(text(r.words)).toBe('大家好');
    expect(r.removed[0].w).toBe('嗯');
    // 剩余词时间不变
    expect(r.words[0].from).toBe(ws[1].from);
  });

  it('句首「那个」被删', () => {
    const ws = mk([['那'], ['个', 0.3], ['方'], ['案']]);
    const r = stripFillers(ws);
    expect(text(r.words)).toBe('方案');
  });

  it('「然后才」不删（语义连接）', () => {
    const ws = mk([['然'], ['后'], ['才'], ['回'], ['本']]);
    const r = stripFillers(ws, { aggressive: true });
    expect(text(r.words)).toBe('然后才回本');
  });

  it('句中无停顿的「这个」不删（保守模式）', () => {
    const ws = mk([['我'], ['觉'], ['得'], ['这'], ['个'], ['方'], ['案']]);
    const r = stripFillers(ws);
    expect(text(r.words)).toBe('我觉得这个方案');
  });

  it('激进模式删句中话语标记', () => {
    const ws = mk([['这'], ['个'], ['方'], ['案']]);
    const r = stripFillers(ws, { aggressive: true });
    expect(text(r.words)).toBe('方案');
  });

  it('气口在句号后也被删', () => {
    const ws = mk([['好', 0.3], ['。'], ['嗯', 0.3], ['下'], ['一'], ['步']]);
    const r = stripFillers(ws);
    expect(text(r.words)).toBe('好。下一步');
  });

  it('不会误删正常字（啊/呀只在单字时删）', () => {
    const ws = mk([['啊'], ['呀'], ['学'], ['习']]);
    const r = stripFillers(ws);
    expect(text(r.words)).toBe('学习');
  });

  it('字符级清口癖：嗯呃啊都去掉', () => {
    expect(stripFillerChars('嗯嗯呃我们啊要去').text).toBe('我们要去');
  });

  it('不误删“额度”里的额', () => {
    expect(stripFillerChars('额度是500万').text).toBe('额度是500万');
    expect(stripFillerChars('呃，额度是500万').text).toBe('额度是500万');
  });
});
