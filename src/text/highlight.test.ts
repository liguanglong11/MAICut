import { describe, expect, it } from 'vitest';
import { applyHighlights, extractNumbers } from './highlight.js';
import { validateDocument } from '../schema/document.js';

describe('关键词高亮', () => {
  it('提取数字（阿拉伯 + 中文）', () => {
    expect(extractNumbers('成本三千八，涨了30%')).toEqual(['三千八', '30%']);
    expect(extractNumbers('第一个要点')).toEqual([]);
  });

  it('写入 highlights 且过 schema', () => {
    const doc: any = {
      version: '1.0', source: { type: 'script' },
      project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
      tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
      assets: {},
      items: [
        { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
        { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '涨了30%' }] },
      ],
    };
    const r = applyHighlights(doc, 'numbers');
    expect((r.doc.items as any[]).find((i) => i.id === 'c1').cues[0].highlights).toEqual(['30%']);
    expect(r.count).toBe(1);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
});
