import { describe, expect, it } from 'vitest';
import { applyCaptionAnimation } from './animation.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '动画' }] },
  ],
});

describe('字幕动画', () => {
  it('设置入场/退场并过校验', () => {
    const r = applyCaptionAnimation(validateDocument(doc()), 'slideUp', 'fade');
    const c = (r.doc.items as any[]).find((i) => i.id === 'c1');
    expect(c.inAnim).toBe('slideUp');
    expect(c.outAnim).toBe('fade');
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
  it('默认 none', () => {
    const d = validateDocument(doc());
    expect((d.items as any[]).find((i) => i.id === 'c1').inAnim).toBe('none');
  });
});
