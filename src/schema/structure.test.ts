import { describe, expect, it } from 'vitest';
import { validateDocument } from './document.js';

const doc = (structure?: any) => ({
  version: '1.0', source: { type: 'script' }, project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }], assets: {},
  items: [{ id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind: 'bigword', params: { lines: [{ text: 'A' }] } }],
  ...(structure ? { structure } : {}),
});
describe('E13 Document.structure candidate', () => {
  it('accepts shots/scenes with time anchors and methods', () => {
    expect(() => validateDocument(doc({ shots: [{ id: 's1', startSec: 0, endSec: 1, method: 'r8', confidence: 0.8 }], scenes: [{ id: 'sc1', startSec: 0, endSec: 1, shotIds: ['s1'], method: 'clip-embedding' }] }))).not.toThrow();
  });
  it('rejects confidence outside 0..1', () => {
    expect(() => validateDocument(doc({ shots: [{ id: 's1', startSec: 0, endSec: 1, confidence: 2 }] }))).toThrow();
  });
  it('documents without structure still validate (backward compatible)', () => {
    expect(() => validateDocument(doc())).not.toThrow();
  });
});
