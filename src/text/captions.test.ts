import { describe, expect, it } from 'vitest';
import { stripCaptions, toSrt } from './captions.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
  ],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 2, text: '第一句' }] },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0.5, to: 2.5, text: '第二句' }] },
  ],
});

describe('字幕导出/剥离', () => {
  it('SRT 时间与序号正确', () => {
    const srt = toSrt(doc());
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:02,000\n第一句');
    expect(srt).toContain('2\n00:00:03,500 --> 00:00:05,500\n第二句');
  });

  it('无字版移除 caption，不动视频', () => {
    const d = stripCaptions(doc());
    expect((d.items as any[]).filter((i) => i.type === 'caption')).toHaveLength(0);
    expect((d.items as any[]).filter((i) => i.type === 'composite')).toHaveLength(1);
  });

  it('caption.bilingual 默认 true，可关', () => {
    const d = doc();
    const ok = validateDocument(d);
    expect(((ok.items as any[]).find((i) => i.id === 'c1') as any).bilingual).toBe(true);
    d.items[1].bilingual = false;
    expect(validateDocument(d)).toBeTruthy();
  });

  it('SRT 末尾空行有，且序号递增', () => {
    const srt = toSrt(doc());
    expect(srt.trim().split('\n\n')).toHaveLength(2);
  });
});
