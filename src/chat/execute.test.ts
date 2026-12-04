import { describe, expect, it } from 'vitest';
import { buildVideoDocument } from '../ingest/video.js';
import { validateDocument } from '../schema/document.js';
import { executeIntent } from './execute.js';

const words = [
  { w: '甲', from: 0, to: 0.5 }, { w: '乙', from: 0.5, to: 1 }, { w: '丙', from: 1, to: 1.5 }, { w: '丁', from: 1.5, to: 2 },
  { w: '戊', from: 3, to: 3.5 }, { w: '己', from: 3.5, to: 4 },
];

const makeDoc = () => buildVideoDocument(words, {
  assetId: 'src_x', assetSrc: 'assets/upload/x.mp4', assetHash: 'x1234567',
  voAssetId: 'vo_x', voSrc: 'assets/vo/x.wav', voHash: 'v1234567',
  durationSec: 5, width: 1080, height: 1920,
});

const shots = (d: any) => d.items.filter((i: any) => i.type === 'composite');

describe('P6 意图执行', () => {
  it('删镜 / 复制 / 移动 / 切分', async () => {
    let r = await executeIntent(makeDoc(), { action: 'delete_shot', shot: 1 });
    expect(shots(r.doc)).toHaveLength(1);
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'split_shot', shot: 1, atSec: 0.5 });
    expect(shots(r.doc)).toHaveLength(3);
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'move_shot', shot: 1, to: 2 });
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'duplicate_shot', shot: 1 });
    expect(shots(r.doc)).toHaveLength(3);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('改镜型 / 改字幕 / 转场', async () => {
    let r = await executeIntent(makeDoc(), { action: 'set_kind', shot: 1, kind: 'chart' });
    expect(shots(r.doc)[0].kind).toBe('chart');
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'set_caption_text', shot: 1, text: '改过的句子' });
    const cap = r.doc.items.find((i: any) => i.type === 'caption') as any;
    expect(cap.cues[0].text).toBe('改过的句子');
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'set_transition', shot: 2, type: 'fade', dur: 0.3 });
    expect((shots(r.doc)[1] as any).transitionIn.type).toBe('fade');
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('转写删词/删句；双语/高亮/卡拉OK', async () => {
    let r = await executeIntent(makeDoc(), { action: 'delete_word', shot: 1, word: 1 });
    expect(shots(r.doc)).toHaveLength(2);
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'delete_sentence', shot: 1 });
    expect(shots(r.doc)).toHaveLength(1);
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'set_bilingual_batch', mode: 'all' });
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'toggle_karaoke', on: true });
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'apply_highlights', mode: 'numbers' });
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('加片头/片尾 / 转场音', async () => {
    let r = await executeIntent(makeDoc(), { action: 'add_template', position: 'head', title: '开场' });
    expect(shots(r.doc).length).toBeGreaterThan(2);
    expect(() => validateDocument(r.doc)).not.toThrow();

    r = await executeIntent(makeDoc(), { action: 'add_transition_sfx' });
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('add_bgm dryRun 不下载、提示确认', async () => {
    const d = makeDoc();
    const r = await executeIntent(d, { action: 'add_bgm' }, { dryRun: true });
    expect(r.sideEffect).toBe(true);
    expect(r.changed).toHaveLength(0);
    expect(r.doc).toEqual(d);
  });

  it('目标越界报错', async () => {
    await expect(executeIntent(makeDoc(), { action: 'delete_shot', shot: 99 })).rejects.toThrow(/没有第 99 镜/);
  });
});
