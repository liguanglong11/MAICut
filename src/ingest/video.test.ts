import { describe, expect, it } from 'vitest';
import { buildVideoDocument, buildVideoDocumentFromAsr } from './video.js';
import { validateDocument } from '../schema/document.js';
import type { Word } from './types.js';

/** 每字 0.2s，词间 0.05s；pauses 指定「该字之后」额外停顿 */
function words(text: string, opts: { start?: number; char?: number; gap?: number; pauses?: Record<number, number> } = {}): Word[] {
  const char = opts.char ?? 0.2;
  const gap = opts.gap ?? 0.05;
  let t = opts.start ?? 0;
  return [...text].map((ch, i) => {
    const from = t;
    const to = +(from + char).toFixed(3);
    t = to + (opts.pauses?.[i] ?? gap);
    return { w: ch, from: +from.toFixed(3), to };
  });
}

const base = {
  assetId: 'src_abc',
  assetSrc: 'assets/upload/abc.mp4',
  assetHash: 'abc12345',
  voAssetId: 'vo_def',
  voSrc: 'assets/vo/def.wav',
  voHash: 'def12345',
  durationSec: 10,
  width: 1080,
  height: 1920,
};

describe('口播视频 → document', () => {
  const ws = [...words('第一句话在这里。'), ...words('第二句话也说完了。', { start: 3 })];

  it('一句一个 talking 镜头 + 原声 + 字幕，且通过 schema', () => {
    const doc = buildVideoDocument(ws, base);
    expect(() => validateDocument(doc)).not.toThrow();
    const talking = doc.items.filter((i: any) => i.type === 'composite');
    const audio = doc.items.filter((i: any) => i.type === 'audio');
    const caps = doc.items.filter((i: any) => i.type === 'caption');
    expect(talking).toHaveLength(2);
    expect(audio).toHaveLength(2);
    expect(caps).toHaveLength(2);
    expect((talking[0] as any).kind).toBe('talking');
    expect((talking[0] as any).params.src).toBe('assets/upload/abc.mp4');
    expect((talking[0] as any).params.sourceAssetId).toBe('src_abc');
    expect((talking[0] as any).params.sourceInSec).toBe(0);
    expect((audio[0] as any).type).toBe('audio');
  });

  it('talking 入点 = 句起点；原声 trimIn 同源；时长一致', () => {
    const doc = buildVideoDocument(ws, base);
    const talking = doc.items.filter((i: any) => i.type === 'composite') as any[];
    const audio = doc.items.filter((i: any) => i.type === 'audio') as any[];
    expect(talking[1].params.startFromSec).toBeCloseTo(3, 2);
    expect(audio[1].trimIn).toBeCloseTo(talking[1].params.startFromSec, 3);
    expect(audio[1].durationInFrames).toBe(talking[1].durationInFrames);
  });

  it('时间轴首尾相接，视频轨不重叠；原声与画面对齐', () => {
    const doc = buildVideoDocument(ws, base);
    const talking = doc.items.filter((i: any) => i.type === 'composite') as any[];
    for (let i = 1; i < talking.length; i++) {
      expect(talking[i].from).toBe(talking[i - 1].from + talking[i - 1].durationInFrames);
    }
    const audio = doc.items.filter((i: any) => i.type === 'audio') as any[];
    expect(audio.map((a) => a.from)).toEqual(talking.map((t) => t.from));
  });

  it('字幕词时间相对句起点，可驱动卡拉 OK', () => {
    const doc = buildVideoDocument(ws, base);
    const cap = doc.items.find((i: any) => i.type === 'caption') as any;
    expect(cap.cues[0].words[0].from).toBe(0);
    expect(cap.cues[0].words.at(-1).to).toBeGreaterThan(0);
    expect(cap.cues[0].speaker).toBe('0');
  });

  it('source 记录原片与 ASR 模型；meta 带标题', () => {
    const doc = buildVideoDocument(ws, { ...base, title: '我的口播' });
    expect(doc.source.assetId).toBe('src_abc');
    expect(doc.source.durationSec).toBe(10);
    expect(doc.source.asrModel).toBeTruthy();
    expect(doc.meta?.title).toBe('我的口播');
    expect(doc.assets['src_abc']?.hasAudio).toBe(true);
    expect(doc.assets['src_abc']?.url).toBe('assets/upload/abc.mp4');
  });

  it('停顿 ≥ 0.35s 断句（两句话即使没标点）', () => {
    const ws2 = [...words('前面没有标点'), ...words('后面开始', { start: 4 })];
    const doc = buildVideoDocument(ws2, { ...base, silenceSec: 0.35 });
    expect(doc.items.filter((i: any) => i.type === 'composite')).toHaveLength(2);
  });

  it('横版视频自动按 16:9 出 1920×1080', () => {
    const doc = buildVideoDocument(ws, { ...base, width: 1920, height: 1080 });
    expect(doc.project.aspect).toBe('16:9');
    expect(doc.project.width).toBe(1920);
    expect(doc.project.height).toBe(1080);
  });

  it('空 words 报 NO_SPEECH', () => {
    expect(() => buildVideoDocument([], base)).toThrow(/没有识别到/);
  });
});

describe('ASR 句组 → document（正式导入路径）', () => {
  const groups = [
    { id: '1', text: '大家好，今天讲三个要点。', from: 0, to: 1.8, words: words('大家好，今天讲三个要点。', { start: 0.2, char: 0.1 }) },
    { id: '2', text: '最后看价格。', from: 3.2, to: 4.5, words: words('最后看价格。', { start: 3.2, char: 0.1 }) },
  ];

  it('保留 ASR 句界：一镜一句，入点用句首锚点', () => {
    const doc = buildVideoDocumentFromAsr(groups, base);
    expect(() => validateDocument(doc)).not.toThrow();
    const shots = doc.items.filter((i: any) => i.type === 'composite') as any[];
    expect(shots).toHaveLength(2);
    // 句首 0 早于首词 0.2，仍应以句首为准
    expect(shots[0].params.startFromSec).toBe(0);
    expect(shots[1].params.startFromSec).toBeCloseTo(3.2, 3);
    const audio = doc.items.filter((i: any) => i.type === 'audio') as any[];
    expect(audio[1].trimIn).toBeCloseTo(3.2, 3);
  });

  it('句内强标点继续细分，逗号不切', () => {
    const g = [{ id: '1', text: '第一句。第二句！', from: 0, to: 4, words: words('第一句。第二句！', { char: 0.2 }) }];
    const doc = buildVideoDocumentFromAsr(g, base);
    const caps = doc.items.filter((i: any) => i.type === 'caption') as any[];
    expect(caps.map((c) => c.cues[0].text)).toEqual(['第一句。', '第二句！']);
  });

  it('字幕文本保留 ASR 标点', () => {
    const doc = buildVideoDocumentFromAsr(groups, base);
    const caps = doc.items.filter((i: any) => i.type === 'caption') as any[];
    expect(caps[0].cues[0].text).toBe('大家好，今天讲三个要点。');
  });
});
