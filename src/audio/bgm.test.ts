import { describe, expect, it } from 'vitest';
import { addBgm } from './bgm.js';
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

describe('配乐', () => {
  it('短曲循环铺满全片', () => {
    const r = addBgm(doc(), { id: 'm1', src: 'assets/bgm/x.mp3', durationSec: 2.5 }); // 75 帧
    const bgm = (r.doc.items as any[]).filter((i) => i.track === 't_music').sort((a, b) => a.from - b.from);
    expect(bgm.length).toBeGreaterThanOrEqual(3);
    expect(bgm[0].from).toBe(0);
    expect(bgm[bgm.length - 1].from + bgm[bgm.length - 1].durationInFrames).toBe(180);
    expect(bgm[0].fadeInSec).toBeGreaterThan(0);
    expect(bgm[bgm.length - 1].fadeOutSec).toBeGreaterThan(0);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('重复应用会替换旧 BGM，不叠加', () => {
    const r1 = addBgm(doc(), { id: 'm1', src: 'assets/bgm/x.mp3', durationSec: 2.5 });
    const r2 = addBgm(r1.doc, { id: 'm2', src: 'assets/bgm/y.mp3', durationSec: 30 });
    const bgm = (r2.doc.items as any[]).filter((i) => i.track === 't_music');
    expect(bgm).toHaveLength(1);
    expect(bgm[0].src).toBe('assets/bgm/y.mp3');
  });
});
