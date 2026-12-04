import { describe, expect, it } from 'vitest';
import { buildVideoDocument } from '../ingest/video.js';
import { validateDocument } from '../schema/document.js';
import { deleteSentence, deleteWord, splitTranscriptAt, updateTranscriptText } from './edit.js';

const words = [
  { w: '甲', from: 0.0, to: 0.5 },
  { w: '乙', from: 0.5, to: 1.0 },
  { w: '丙', from: 1.0, to: 1.5 },
  { w: '丁', from: 1.5, to: 2.0 },
  { w: '戊', from: 3.0, to: 3.5 },
  { w: '己', from: 3.5, to: 4.0 },
];

const base = {
  assetId: 'src_x',
  assetSrc: 'assets/upload/x.mp4',
  assetHash: 'x1234567',
  voAssetId: 'vo_x',
  voSrc: 'assets/vo/x.wav',
  voHash: 'v1234567',
  durationSec: 5,
  width: 1080,
  height: 1920,
};

const makeDoc = () => buildVideoDocument(words, base);
const shotsOf = (d: any) => d.items.filter((i: any) => i.type === 'composite').sort((a: any, b: any) => a.from - b.from);
const capsOf = (d: any) => d.items.filter((i: any) => i.type === 'caption').sort((a: any, b: any) => a.from - b.from);
const voicesOf = (d: any) => d.items.filter((i: any) => i.type === 'audio' && i.track === 't_voice').sort((a: any, b: any) => a.from - b.from);
const total = (d: any) => Math.max(...d.items.map((i: any) => i.from + i.durationInFrames));

describe('转写编辑：删句', () => {
  it('删整句：镜头/原声/字幕一起删，后面左移', () => {
    const doc = makeDoc();
    const r = deleteSentence(doc, shotsOf(doc)[0].id);
    expect(() => validateDocument(r.doc)).not.toThrow();
    expect(shotsOf(r.doc)).toHaveLength(1);
    expect(capsOf(r.doc)[0].cues[0].text).toBe('戊己');
    expect(total(r.doc)).toBe(30);
  });
});

describe('转写编辑：删词', () => {
  it('删中间词：切成左/右两镜，画面/原声跳过该词', () => {
    const doc = makeDoc();
    const r = deleteWord(doc, shotsOf(doc)[0].id, 1); // 乙
    expect(() => validateDocument(r.doc)).not.toThrow();
    const shots = shotsOf(r.doc);
    expect(shots).toHaveLength(3);
    expect(shots[0]).toMatchObject({ from: 0, durationInFrames: 15 });
    expect(shots[1]).toMatchObject({ from: 15, durationInFrames: 30 });
    expect(shots[1].params.startFromSec).toBeCloseTo(1.0, 3);
    expect(capsOf(r.doc).map((c: any) => c.cues[0].text)).toEqual(['甲', '丙丁', '戊己']);
    expect(capsOf(r.doc)[1].cues[0].words.map((w: any) => w.w)).toEqual(['丙', '丁']);
    const voices = voicesOf(r.doc);
    expect(voices[0].trimIn).toBeCloseTo(0, 3);
    expect(voices[1].trimIn).toBeCloseTo(1.0, 3);
    expect(total(r.doc)).toBe(75); // 90 - 15
  });

  it('删首词：从句首剪，右段从词后开始', () => {
    const doc = makeDoc();
    const r = deleteWord(doc, shotsOf(doc)[0].id, 0); // 甲
    expect(() => validateDocument(r.doc)).not.toThrow();
    const shots = shotsOf(r.doc);
    expect(shots[0]).toMatchObject({ from: 0, durationInFrames: 45 });
    expect(shots[0].params.startFromSec).toBeCloseTo(0.5, 3);
    expect(capsOf(r.doc)[0].cues[0].text).toBe('乙丙丁');
    expect(total(r.doc)).toBe(75);
  });

  it('删末词：句尾剪掉，左段保留', () => {
    const doc = makeDoc();
    const r = deleteWord(doc, shotsOf(doc)[0].id, 3); // 丁
    expect(() => validateDocument(r.doc)).not.toThrow();
    const shots = shotsOf(r.doc);
    expect(shots[0]).toMatchObject({ from: 0, durationInFrames: 45 });
    expect(shots[1].from).toBe(45); // 第二句左移
    expect(capsOf(r.doc)[0].cues[0].text).toBe('甲乙丙');
    expect(total(r.doc)).toBe(75);
  });

  it('wordIndex 越界报错', () => {
    const doc = makeDoc();
    expect(() => deleteWord(doc, shotsOf(doc)[0].id, 99)).toThrow(/超出范围/);
  });
});

describe('转写编辑：改字 / 切分基础', () => {
  it('改文本；与词时间不一致时清掉 words', () => {
    const doc = makeDoc();
    const r = updateTranscriptText(doc, shotsOf(doc)[0].id, '改过的句子');
    expect(() => validateDocument(r.doc)).not.toThrow();
    const cap = capsOf(r.doc)[0];
    expect(cap.cues[0].text).toBe('改过的句子');
    expect(cap.cues[0].words).toBeUndefined();
  });

  it('splitTranscriptAt 同步调整镜头入点与音频 trimIn', () => {
    const doc = makeDoc();
    const r = splitTranscriptAt(doc, shotsOf(doc)[0].id, 30); // 1.0s
    expect(() => validateDocument(r.doc)).not.toThrow();
    const shots = shotsOf(r.doc);
    expect(shots[0].durationInFrames).toBe(30);
    expect(shots[1].params.startFromSec).toBeCloseTo(1.0, 3);
    expect(shots[1].params.sourceInSec).toBeCloseTo(1.0, 3);
    expect(voicesOf(r.doc)[1].trimIn).toBeCloseTo(1.0, 3);
    expect(capsOf(r.doc)[1].cues[0].text).toBe('丙丁');
  });
});
