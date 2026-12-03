import { describe, expect, it } from 'vitest';
import { applyJCut } from './audio-cuts.js';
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
  assets: {
    a: { id: 'a', hash: 'aaaaaaaaaaaaaaaa', type: 'audio', durationSec: 3, provenance: { source: 'library', aiGenerated: false } },
    b: { id: 'b', hash: 'bbbbbbbbbbbbbbbb', type: 'audio', durationSec: 3, provenance: { source: 'library', aiGenerated: false } },
  },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'B' }] },
    { id: 'vo1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 90, assetId: 'a', src: 'vo/1.wav' },
    { id: 'vo2', type: 'audio', track: 't_voice', from: 90, durationInFrames: 90, assetId: 'b', src: 'vo/2.wav' },
  ],
});

describe('J-cut', () => {
  it('下一句旁白提前，画面/字幕不动', () => {
    const r = applyJCut(doc(), 0.3);
    const vo2 = (r.doc.items as any[]).find((i) => i.id === 'vo2');
    const s2 = (r.doc.items as any[]).find((i) => i.id === 's2');
    const c2 = (r.doc.items as any[]).find((i) => i.id === 'c2');
    expect(vo2.from).toBe(90 - 9);
    expect(s2.from).toBe(90);
    expect(c2.from).toBe(90);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('第一句不动', () => {
    const r = applyJCut(doc(), 0.3);
    const vo1 = (r.doc.items as any[]).find((i) => i.id === 'vo1');
    expect(vo1.from).toBe(0);
  });

  it('0 秒不改', () => {
    expect(applyJCut(doc(), 0).changed).toHaveLength(0);
  });
});
