import { describe, expect, it } from 'vitest';
import { applySentenceStyles } from './styles.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'title', params: { title: '标题' } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '标题句' }] },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: '正文' }] } },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '正文句' }] },
  ],
});

describe('按句样式预设', () => {
  it('标题句更大且高亮，正文更小', () => {
    const r = applySentenceStyles(validateDocument(doc()), 'title-accent');
    const c1 = (r.doc.items as any[]).find((i) => i.id === 'c1').cues[0].style;
    const c2 = (r.doc.items as any[]).find((i) => i.id === 'c2').cues[0].style;
    expect(c1.sizePct).toBeGreaterThan(c2.sizePct);
    expect(c1.color).toBe('#3DFF7C');
    expect(r.count).toBe(2);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('reset 清空逐句样式', () => {
    const a = applySentenceStyles(validateDocument(doc()), 'title-accent');
    const b = applySentenceStyles(a.doc, 'reset');
    const c1 = (b.doc.items as any[]).find((i) => i.id === 'c1').cues[0];
    expect(c1.style).toBeUndefined();
  });
});
