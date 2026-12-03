import { describe, expect, it } from 'vitest';
import { setCueBilingual, findCueAt } from './bilingual.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [
      { from: 0, to: 1.5, text: '第一句', textEn: 'First' },
      { from: 1.5, to: 3, text: '第二句', textEn: 'Second' },
    ] },
  ],
});

describe('按句双语开关', () => {
  it('默认显示英文', () => {
    const d = validateDocument(doc());
    expect(((d.items as any[]).find((i) => i.id === 'c1') as any).cues[0].bilingual).toBe(true);
  });

  it('关掉某一句', () => {
    const r = setCueBilingual(validateDocument(doc()), 'c1', 1, false);
    const cues = (r.doc.items as any[]).find((i) => i.id === 'c1').cues;
    expect(cues[1].bilingual).toBe(false);
    expect(cues[0].bilingual).toBe(true);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('按帧找到对应句', () => {
    const hit = findCueAt(doc(), 60); // 2s → 第二句
    expect(hit?.cueIndex).toBe(1);
    expect(hit?.bilingual).toBe(true);
  });
});
