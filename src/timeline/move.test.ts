import { describe, expect, it } from 'vitest';
import { moveItem } from './move.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_voice', type: 'audio', z: 0 }],
  assets: { a: { id: 'a', hash: 'aaaaaaaaaaaaaaaa', type: 'audio', durationSec: 3, provenance: { source: 'library', aiGenerated: false } } },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'vo1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'a', src: 'vo/1.wav' },
  ],
});

describe('移动时间轴 item', () => {
  it('音频可以移动并过校验', () => {
    const r = moveItem(doc(), 'vo1', 45);
    expect((r.doc.items as any[]).find((i) => i.id === 'vo1').from).toBe(45);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
  it('不能小于 0', () => {
    expect(moveItem(doc(), 'vo1', -10).from).toBe(0);
  });
  it('镜头拒绝直接拖动', () => {
    expect(() => moveItem(doc(), 's1', 10)).toThrow(/镜头/);
  });
});
