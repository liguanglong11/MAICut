import { describe, expect, it } from 'vitest';
import { setCueBilingual, findCueAt, setBilingualBatch } from './bilingual.js';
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

  it('批量：仅标题镜', () => {
    const d: any = doc();
    d.items.push({ id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'title', params: { title: 'T' } });
    d.items.push({ id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '标题', textEn: 'Title' }] });
    const r = setBilingualBatch(validateDocument(d), 'titles');
    const c1 = (r.doc.items as any[]).find((i) => i.id === 'c1');
    const c2 = (r.doc.items as any[]).find((i) => i.id === 'c2');
    expect(c1.cues.every((c: any) => c.bilingual === false)).toBe(true);
    expect(c2.cues[0].bilingual).toBe(true);
    expect(r.count).toBe(1);
  });

  it('批量：全关/全部', () => {
    const off = setBilingualBatch(validateDocument(doc()), 'none');
    expect(off.count).toBe(0);
    expect((off.doc.items as any[]).find((i) => i.id === 'c1').cues.every((c: any) => c.bilingual === false)).toBe(true);
    const on = setBilingualBatch(validateDocument(doc()), 'all');
    expect(on.count).toBe(2);
  });

  it('按帧找到对应句', () => {
    const hit = findCueAt(doc(), 60); // 2s → 第二句
    expect(hit?.cueIndex).toBe(1);
    expect(hit?.bilingual).toBe(true);
  });
});
