import { describe, expect, it } from 'vitest';
import { batchDelete, batchDuplicate, duplicateShot, insertItem, reorderShots, rippleDelete, splitAt, totalFrames } from './edit.js';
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
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
    { id: 's3', type: 'composite', track: 't_video', from: 180, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'C' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'A' }] },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'B' }] },
    { id: 'c3', type: 'caption', track: 't_sub', from: 180, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'C' }] },
  ],
});

const items = (d: any) => d.items.filter((i: any) => i.track === 't_video').sort((a: any, b: any) => a.from - b.from);

describe('时间轴编辑', () => {
  it('切开镜头：两段时长相加不变', () => {
    const r = splitAt(doc(), 's1', 30);
    const v = items(r.doc);
    expect(v.map((i: any) => [i.from, i.durationInFrames])).toEqual([[0, 30], [30, 60], [90, 90], [180, 90]]);
    expect(totalFrames(r.doc)).toBe(270);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('切开字幕：cue 按时间拆成两段', () => {
    const r = splitAt(doc(), 'c1', 45);
    const caps: any[] = r.doc.items.filter((i: any) => i.type === "caption" && i.track === "t_sub");
    const left = caps.find((c: any) => c.id === 'c1')!;
    const right = caps.find((c: any) => c.id !== 'c1' && c.from === 45)!;
    expect(left.cues[0].to).toBeCloseTo(1.5);
    expect(right.cues[0].to).toBeCloseTo(1.5);
  });

  it('切点越界/音频 拒绝', () => {
    expect(() => splitAt(doc(), 's1', 0)).toThrow();
    expect(() => splitAt(doc(), 's1', 90)).toThrow();
    const d = doc();
    d.items.push({ id: 'a1', type: 'audio', track: 't_audio', from: 0, durationInFrames: 90, assetId: 'x' });
    d.tracks.push({ id: 't_audio', type: 'audio', z: 0 });
    expect(() => splitAt(d, 'a1', 30)).toThrow(/音频/);
  });

  it('波纹删除：整镜删除，后面左移', () => {
    const r = rippleDelete(doc(), 90, 180);
    expect(items(r.doc).map((i: any) => i.id)).toEqual(['s1', 's3']);
    expect(items(r.doc)[1].from).toBe(90);
    expect(totalFrames(r.doc)).toBe(180);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('波纹删除：跨镜区间，两侧截短/前移', () => {
    const r = rippleDelete(doc(), 60, 120);
    const v = items(r.doc);
    // s1 0-90 被切掉 60-90 → 60 帧；s2 90-180 被切掉 90-120 → 前移到 60，剩 60；s3 180→120
    expect(v.map((i: any) => [i.id, i.from, i.durationInFrames])).toEqual([
      ['s1', 0, 60],
      ['s2', 60, 60],
      ['s3', 120, 90],
    ]);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('拖拽排序：整束（镜头+字幕）一起动并重排时间', () => {
    const r = reorderShots(doc(), 's3', 0);
    const v = items(r.doc);
    expect(v.map((i: any) => i.id)).toEqual(['s3', 's1', 's2']);
    expect(v.map((i: any) => i.from)).toEqual([0, 90, 180]);
    const c3 = r.doc.items.find((i: any) => i.id === 'c3') as any;
    const c1 = r.doc.items.find((i: any) => i.id === 'c1') as any;
    expect(c3.from).toBe(0);
    expect(c1.from).toBe(90);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('批量删除：删掉第 1、3 镜，只剩第 2 镜且从头开始', () => {
    const r = batchDelete(doc(), [
      { from: 0, to: 90 },
      { from: 180, to: 270 },
    ]);
    const v = items(r.doc);
    expect(v.map((i: any) => i.id)).toEqual(['s2']);
    expect(v[0].from).toBe(0);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('批量复制：两个镜头各复制一份，总镜数 +2', () => {
    const r = batchDuplicate(doc(), ['s1', 's2']);
    const v = items(r.doc);
    expect(v.length).toBe(5);
    expect(totalFrames(r.doc)).toBe(450);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('复制镜头：插在原镜之后，后续右移，字幕跟随但不复制音频', () => {
    const r = duplicateShot(doc(), 's1');
    const v = items(r.doc);
    expect(v.length).toBe(4);
    expect(v.map((i: any) => i.id).slice(0, 3)).toEqual(['s1', r.newId, 's2']);
    expect(v[1].from).toBe(90);
    expect(v[2].from).toBe(180);
    const cap = r.doc.items.find((i: any) => i.type === 'caption' && i.from === 90 && i.id !== 'c2');
    expect(cap).toBeTruthy();
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('插入片段：后面整体右移', () => {
    const ins = { id: 'new', type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind: 'bigword', params: { lines: [{ text: 'X' }] } };
    const r = insertItem(doc(), ins, 90);
    const v = items(r.doc);
    expect(v.map((i: any) => [i.from, i.durationInFrames])).toEqual([[0, 90], [90, 30], [120, 90], [210, 90]]);
    expect(totalFrames(r.doc)).toBe(300);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
});
