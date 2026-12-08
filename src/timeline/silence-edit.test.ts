import { describe, expect, it } from 'vitest';
import { removeSilence } from './silence-edit.js';

function doc(): any {
  return {
    project: { fps: 30 },
    items: [
      { id: 's1', type: 'composite', kind: 'talking', from: 0, durationInFrames: 90, params: { sourceInSec: 0, startFromSec: 0 } },
      { id: 'c1', type: 'caption', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '一句字幕' }] },
      { id: 'a1', type: 'audio', from: 0, durationInFrames: 90, trimIn: 0, src: 'x.wav' },
    ],
  };
}

describe('音频去气口时间轴', () => {
  it('删除中间 1 秒，composite/字幕/音频都重排', () => {
    const r = removeSilence(doc(), [{ start: 1, end: 2 }]);
    expect(r.removedSec).toBe(1);
    const s = r.doc.items.filter((x: any) => x.type === 'composite');
    expect(s).toHaveLength(2);
    expect(s[0].from).toBe(0);
    expect(s[0].durationInFrames).toBe(30);
    expect(s[1].from).toBe(30);
    expect(s[0].from + s[0].durationInFrames).toBe(s[1].from);
    expect(s[1].durationInFrames).toBe(30);
    expect((s[1] as any).params.sourceInSec).toBeCloseTo(2, 2);
    const caps = r.doc.items.filter((x: any) => x.type === 'caption');
    expect(caps).toHaveLength(2);
    expect(caps[1].from).toBe(30);
    const audio = r.doc.items.filter((x: any) => x.type === 'audio');
    expect(audio).toHaveLength(2);
    expect(audio[1].trimIn).toBeCloseTo(2, 2);
  });

  it('未被切开的后续 item 也 ripple', () => {
    const r = removeSilence(doc(), [{ start: 0, end: 3 }]);
    expect(r.doc.items).toHaveLength(0);
  });
});
