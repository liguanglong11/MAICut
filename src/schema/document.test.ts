import { describe, expect, it } from 'vitest';
import { validateDocument, type DocumentT } from './document.js';

const base = (): any => ({
  version: '1.0',
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 40 },
  ],
  assets: {
    v_1: {
      id: 'v_1',
      hash: 'sha1:abcdef123456',
      type: 'video',
      width: 1080,
      height: 1920,
      orientation: 'portrait',
    },
  },
  items: [
    { id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword' },
    {
      id: 'i2',
      type: 'caption',
      track: 't_sub',
      from: 0,
      durationInFrames: 90,
      cues: [{ from: 0, to: 1.5, text: '还能重新布置灯光' }],
    },
  ],
});

describe('document schema v0', () => {
  it('最小合法文档通过', () => {
    const d = validateDocument(base());
    expect(d.project.fps).toBe(30);
    expect(d.items).toHaveLength(2);
  });

  it('画幅与宽高不一致时报错', () => {
    const d = base();
    d.project = { aspect: '9:16', width: 1920, height: 1080, fps: 30 };
    expect(() => validateDocument(d)).toThrow(/应为竖版/);
  });

  it('引用不存在的 track 报错', () => {
    const d = base();
    d.items[0].track = 't_nope';
    expect(() => validateDocument(d)).toThrow(/不存在的 track/);
  });

  it('引用不存在的 asset 报错', () => {
    const d = base();
    d.items.push({ id: 'i3', type: 'video', track: 't_video', from: 90, durationInFrames: 30, assetId: 'v_missing' });
    expect(() => validateDocument(d)).toThrow(/不存在的 asset/);
  });

  it('同轨重叠报错', () => {
    const d = base();
    d.items.push({ id: 'i3', type: 'composite', track: 't_video', from: 60, durationInFrames: 60, kind: 'stat' });
    expect(() => validateDocument(d)).toThrow(/重叠/);
  });

  it('item id 重复报错', () => {
    const d = base();
    d.items.push({ id: 'i1', type: 'composite', track: 't_video', from: 90, durationInFrames: 30, kind: 'stat' });
    expect(() => validateDocument(d)).toThrow(/id 重复/);
  });

  it('cue.to <= cue.from 报错', () => {
    const d = base();
    d.items[1].cues = [{ from: 2, to: 1, text: 'x' }];
    expect(() => validateDocument(d)).toThrow();
  });
});
