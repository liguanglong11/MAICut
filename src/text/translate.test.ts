import { describe, expect, it } from 'vitest';
import { toSrt } from './captions.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_sub', type: 'caption', z: 20 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '你好', textEn: 'Hello' }] },
  ],
});

describe('双语 SRT', () => {
  it('中文轨', () => {
    expect(toSrt(doc(), { lang: 'zh' })).toContain('你好');
    expect(toSrt(doc(), { lang: 'zh' })).not.toContain('Hello');
  });
  it('英文轨', () => {
    expect(toSrt(doc(), { lang: 'en' })).toContain('Hello');
  });
  it('双语轨', () => {
    expect(toSrt(doc(), { lang: 'both' })).toContain('你好\nHello');
  });
  it('缺英文时英文轨回退中文', () => {
    const d = doc();
    delete d.items[1].cues[0].textEn;
    expect(toSrt(d, { lang: 'en' })).toContain('你好');
  });
});
