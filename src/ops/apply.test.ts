import { describe, expect, it } from 'vitest';
import { applyOps, documentFingerprints, itemFingerprint, parsePointer } from './apply.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 40 },
  ],
  assets: {},
  items: [
    { id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'i2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
  ],
});

describe('ops 应用', () => {
  it('解析 JSON Pointer', () => {
    expect(parsePointer('/items/1/params/title')).toEqual(['items', '1', 'params', 'title']);
  });

  it('set 修改字段 → 只有该 item 指纹变化', () => {
    const before = documentFingerprints(doc());
    const r = applyOps(doc(), [{ op: 'set', path: '/items/1/params/lines/0/text', value: '改过' }]);
    const after = documentFingerprints(r.doc);
    expect(after.i1).toBe(before.i1);
    expect(after.i2).not.toBe(before.i2);
    expect(r.changedItems).toEqual(['i2']);
  });

  it('replace 目标不存在 → 报错', () => {
    expect(() => applyOps(doc(), [{ op: 'replace', path: '/items/0/params/nope', value: 1 }])).toThrow(/不存在/);
  });

  it('remove 后 items 变短，且该 id 记入 changed', () => {
    const r = applyOps(doc(), [{ op: 'remove', path: '/items/1' }]);
    expect(r.doc.items).toHaveLength(1);
    expect(r.changedItems).toContain('i2');
  });

  it('append 追加 item', () => {
    const r = applyOps(doc(), [
      { op: 'append', path: '/items', value: { id: 'i3', type: 'composite', track: 't_video', from: 180, durationInFrames: 30, kind: 'stat', params: { title: 'x', value: '1' } } },
    ]);
    expect(r.doc.items).toHaveLength(3);
    expect(r.changedItems).toContain('i3');
  });

  it('reason 不参与指纹（改理由不该触发重渲）', () => {
    const a = { id: 'x', type: 'composite', from: 0, durationInFrames: 30, reason: '甲' };
    const b = { ...a, reason: '乙' };
    expect(itemFingerprint(a)).toBe(itemFingerprint(b));
  });

  it('非法路径报错', () => {
    expect(() => applyOps(doc(), [{ op: 'set', path: 'items/0', value: 1 }])).toThrow(/必须从 \//);
  });
});
