import { describe, expect, it } from 'vitest';
import { checkDocument, formatGate, textsOnScreen } from './gate.js';
import { validateDocument } from '../schema/document.js';

const mk = (items: any[]): any =>
  validateDocument({
    version: '1.0',
    source: { type: 'script' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
    tracks: [
      { id: 't_video', type: 'video', z: 10 },
      { id: 't_sub', type: 'caption', z: 20 },
    ],
    assets: {},
    items,
  });

const card = (text: string) => ({
  id: 's1',
  type: 'composite',
  track: 't_video',
  from: 0,
  durationInFrames: 90,
  kind: 'bigword',
  params: { lines: [{ text }] },
});

const cap = (text: string) => ({
  id: 'c1',
  type: 'caption',
  track: 't_sub',
  from: 0,
  durationInFrames: 90,
  cues: [{ from: 0, to: 3, text }],
});

describe('合规闸门', () => {
  it('字幕里的违规词能拦住', () => {
    const g = checkDocument(mk([card('成本'), cap('我们是行业第一')]));
    expect(g.blocked).toBe(true);
    expect(g.hits.some((h) => h.where === 'caption' && h.word === '第一')).toBe(true);
  });

  it('卡文里的违规词也能拦住', () => {
    const g = checkDocument(mk([card('100%有效'), cap('好')]));
    expect(g.blocked).toBe(true);
    expect(g.hits.some((h) => h.where === 'card')).toBe(true);
  });

  it('干净文档不拦', () => {
    const g = checkDocument(mk([card('成本结构'), cap('先看成本结构')]));
    expect(g.blocked).toBe(false);
    expect(g.blockCount).toBe(0);
  });

  it('「第一步」不误报', () => {
    const g = checkDocument(mk([card('第一步'), cap('第一步先算账')]));
    expect(g.blocked).toBe(false);
  });

  it('只取上屏文字（不扫音频/素材）', () => {
    const texts = textsOnScreen(mk([card('甲'), cap('乙')]));
    expect(texts.map((t) => t.text).sort()).toEqual(['乙', '甲']);
  });

  it('摘要可读', () => {
    const g = checkDocument(mk([card('行业第一'), cap('好')]));
    expect(formatGate(g)[0]).toContain('第一');
  });
});
