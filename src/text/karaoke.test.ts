import { describe, expect, it } from 'vitest';
import { setKaraoke } from './karaoke.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '逐字变色' }] },
  ],
});

describe('卡拉 OK', () => {
  it('开关 caption.karaoke', () => {
    const on = setKaraoke(validateDocument(doc()), true);
    expect((on.doc.items as any[]).find((i) => i.id === 'c1').karaoke).toBe(true);
    const off = setKaraoke(on.doc, false);
    expect((off.doc.items as any[]).find((i) => i.id === 'c1').karaoke).toBe(false);
  });
});
