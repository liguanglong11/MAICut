import { describe, expect, it } from 'vitest';
import { buildVideoDocument } from '../ingest/video.js';
import { validateDocument } from '../schema/document.js';
import { deleteAudio, duplicateAudio, splitAudioAt } from './audio-edit.js';
import { applyLCut } from './audio-cuts.js';

const words = [
  { w: '甲', from: 0, to: 0.5 }, { w: '乙', from: 0.5, to: 1 }, { w: '丙', from: 1, to: 1.5 }, { w: '丁', from: 1.5, to: 2 },
  { w: '戊', from: 3, to: 3.5 }, { w: '己', from: 3.5, to: 4 },
];
const makeDoc = () => buildVideoDocument(words, {
  assetId: 'src_x', assetSrc: 'assets/upload/x.mp4', assetHash: 'x1234567',
  voAssetId: 'vo_x', voSrc: 'assets/vo/x.wav', voHash: 'v1234567',
  durationSec: 5, width: 1080, height: 1920,
});
const voices = (d: any) => d.items.filter((i: any) => i.type === 'audio' && i.track === 't_voice').sort((a: any, b: any) => a.from - b.from);

describe('P4 音频轨编辑', () => {
  it('切开：右段 from/trimIn 接续，时间轴不重叠', () => {
    const doc = makeDoc();
    const a = voices(doc)[0];
    const r = splitAudioAt(doc, a.id, 15);
    expect(() => validateDocument(r.doc)).not.toThrow();
    const [left, right] = voices(r.doc);
    expect(left.durationInFrames).toBe(15);
    expect(right.from).toBe(15);
    expect(right.durationInFrames).toBe(45);
    expect(right.trimIn).toBeCloseTo(0.5, 3);
  });

  it('删除音频：本轨后续左移', () => {
    const doc = makeDoc();
    const [a1, a2] = voices(doc);
    const r = deleteAudio(doc, a1.id);
    expect(() => validateDocument(r.doc)).not.toThrow();
    expect(voices(r.doc)).toHaveLength(1);
    expect(voices(r.doc)[0].from).toBe(0);
    expect(voices(r.doc)[0].id).toBe(a2.id);
  });

  it('复制音频：副本紧随其后，本轨后续右移', () => {
    const doc = makeDoc();
    const [a1, a2] = voices(doc);
    const r = duplicateAudio(doc, a1.id);
    expect(() => validateDocument(r.doc)).not.toThrow();
    const list = voices(r.doc);
    expect(list).toHaveLength(3);
    expect(list[1].from).toBe(a1.durationInFrames);
    expect(list[2].from).toBe(a2.from + a1.durationInFrames);
  });
});

describe('P4 L-cut', () => {
  it('前句延长 d，声音跨过切点；画面/字幕不动', () => {
    const doc = makeDoc();
    const before = JSON.stringify(doc.items.filter((i: any) => i.type !== 'audio'));
    const [a1, a2] = voices(doc);
    const r = applyLCut(doc, 0.3);
    expect(() => validateDocument(r.doc)).not.toThrow();
    const [b1, b2] = voices(r.doc);
    expect(b1.durationInFrames).toBe(a1.durationInFrames + 9);
    expect(b2.from).toBe(a2.from);
    expect(JSON.stringify(r.doc.items.filter((i: any) => i.type !== 'audio'))).toBe(before);
    expect(r.changed.length).toBeGreaterThan(0);
  });

  it('0 秒不产生改动', () => {
    const doc = makeDoc();
    const r = applyLCut(doc, 0);
    expect(r.changed).toHaveLength(0);
  });
});
