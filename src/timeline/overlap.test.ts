import { describe, expect, it } from 'vitest';
import { relayoutByTransitions, renderRanges } from './overlap.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
    { id: 't_voice', type: 'audio', z: 0 },
  ],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] }, transitionIn: { type: 'fade', dur: 0.5 } },
    { id: 's3', type: 'composite', track: 't_video', from: 180, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'C' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'A' }] },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'B' }] },
  ],
});

describe('交叉转场布局', () => {
  it('有转场的镜头起点前移 d 帧，后续跟着前移', () => {
    const r = relayoutByTransitions(doc());
    const v = (r.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
    expect(v.map((i) => i.from)).toEqual([0, 75, 165]);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('整束元素跟着镜头走', () => {
    const r = relayoutByTransitions(doc());
    const c2 = (r.doc.items as any[]).find((i) => i.id === 'c2');
    expect(c2.from).toBe(75);
  });

  it('渲染区间裁掉重叠：总帧数 = 各区间之和', () => {
    const r = relayoutByTransitions(doc());
    const ranges = renderRanges(r.doc);
    expect(ranges.map((x) => [x.start, x.end])).toEqual([
      [0, 74],
      [15, 89],
      [0, 89],
    ]);
    expect(ranges.reduce((a, x) => a + x.frames, 0)).toBe(75 + 75 + 90);
  });
});
