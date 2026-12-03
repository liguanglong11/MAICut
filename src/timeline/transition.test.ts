import { describe, expect, it } from 'vitest';
import { TRANSITION_TYPES, setTransition } from './transition.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
  ],
});

describe('入场转场', () => {
  it('设置 fade 后能过 schema', () => {
    const r = setTransition(doc(), 's2', 'fade', 0.4);
    expect((r.doc.items as any[])[1].transitionIn).toEqual({ type: 'fade', dur: 0.4 });
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('超过上限自动夹到 50% 较短镜', () => {
    const r = setTransition(doc(), 's2', 'zoomIn', 5);
    expect(r.dur).toBeCloseTo(1.5); // 90 帧 = 3s，50% = 1.5s
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('none 会移除转场', () => {
    const r1 = setTransition(doc(), 's2', 'fade');
    const r2 = setTransition(r1.doc, 's2', 'none');
    expect((r2.doc.items as any[])[1].transitionIn).toBeUndefined();
  });

  it('未知类型拒绝', () => {
    expect(() => setTransition(doc(), 's2', 'bogus')).toThrow(/未知/);
  });

  it('所有类型都能过 schema', () => {
    for (const t of TRANSITION_TYPES) {
      const r = setTransition(doc(), 's2', t, 0.3);
      expect(() => validateDocument(r.doc)).not.toThrow();
    }
  });
});
