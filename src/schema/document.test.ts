import { describe, expect, it } from 'vitest';
import { validateDocument, type DocumentT } from './document.js';

const base = (): any => ({
  version: '1.0',
  source: { type: 'talking', refId: 'v_src_1' },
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
    {
      id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword',
      params: { lines: [{ text: '第一句' }] },
    },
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
    d.items.push({ id: 'i3', type: 'composite', track: 't_video', from: 60, durationInFrames: 60, kind: 'stat', params: { title: 'x', value: '1' } });
    expect(() => validateDocument(d)).toThrow(/重叠/);
  });

  it('缺 source 报错（五条输入线必须登记来源）', () => {
    const d = base();
    delete d.source;
    expect(() => validateDocument(d)).toThrow();
  });

  it('bigword 的 lines 为空报错（已知 kind 的 params 被校验）', () => {
    const d = base();
    d.items[0].params = { lines: [] };
    expect(() => validateDocument(d)).toThrow(/params/);
  });

  it('转场时长超过较短镜 50% 报错', () => {
    const d = base();
    d.items.push({
      id: 'i3', type: 'composite', track: 't_video', from: 90, durationInFrames: 30, kind: 'stat',
      params: { title: 'x', value: '1' },
      transitionIn: { type: 'fade', dur: 1.0 }, // 30 帧 = 1s，上限 0.5s
    });
    expect(() => validateDocument(d)).toThrow(/transitionIn/);
  });

  it('caption 可独立设 style', () => {
    const d = base();
    d.items[1].style = { sizePct: 0.06, maxLines: 2 };
    const out = validateDocument(d);
    expect((out.items[1] as any).style.sizePct).toBe(0.06);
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

describe('新增镜型参数', () => {
  it('compare 需要左右两栏', () => {
    const doc = {
      version: '1.0',
      source: { type: 'script' },
      project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
      tracks: [{ id: 't_video', type: 'video', z: 10 }],
      assets: {},
      items: [
        { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'compare', params: { left: { text: 'A' }, right: { label: '而是', text: 'B' } } },
      ],
    };
    expect(() => validateDocument(doc as any)).not.toThrow();
  });

  it('reveal 的 items 至少 2 条', () => {
    const base = (items: string[]) => ({
      version: '1.0',
      source: { type: 'script' },
      project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
      tracks: [{ id: 't_video', type: 'video', z: 10 }],
      assets: {},
      items: [{ id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'reveal', params: { items } }],
    });
    expect(() => validateDocument(base(['一', '二']) as any)).not.toThrow();
    expect(() => validateDocument(base(['一']) as any)).toThrow();
  });
});

describe('第三批镜型参数', () => {
  const base = (kind: string, params: any) => ({
    version: '1.0',
    source: { type: 'script' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
    tracks: [{ id: 't_video', type: 'video', z: 10 }],
    assets: {},
    items: [{ id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind, params }],
  });

  it('chart 的 series 不能为空', () => {
    expect(() => validateDocument(base('chart', { series: [{ label: 'a', value: 1 }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('chart', { series: [] }) as any)).toThrow();
  });

  it('still_kenburns 需要 src', () => {
    expect(() => validateDocument(base('still_kenburns', { src: 'assets/still/x.jpg' }) as any)).not.toThrow();
    expect(() => validateDocument(base('still_kenburns', {}) as any)).toThrow();
  });

  it('slide 需要标题和至少两条', () => {
    const ok = { title: '清单', items: [{ no: '01', title: 'A' }, { no: '02', title: 'B' }] };
    expect(() => validateDocument(base('slide', ok) as any)).not.toThrow();
    expect(() => validateDocument(base('slide', { title: 'x', items: [{ title: 'A' }] }) as any)).toThrow();
  });
});

describe('第四批镜型参数', () => {
  const base = (kind: string, params: any) => ({
    version: '1.0',
    source: { type: 'script' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
    tracks: [{ id: 't_video', type: 'video', z: 10 }],
    assets: {},
    items: [{ id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind, params }],
  });

  it('datacard 至少 2 项', () => {
    expect(() => validateDocument(base('datacard', { items: [{ label: 'a', value: 1 }, { label: 'b', value: 2 }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('datacard', { items: [{ label: 'a', value: 1 }] }) as any)).toThrow();
  });

  it('timeline 至少 2 节点', () => {
    expect(() => validateDocument(base('timeline', { items: [{ time: '1', label: 'a' }, { time: '2', label: 'b' }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('timeline', { items: [{ time: '1', label: 'a' }] }) as any)).toThrow();
  });

  it('formula 需要表达式', () => {
    expect(() => validateDocument(base('formula', { expression: 'A = B + C' }) as any)).not.toThrow();
    expect(() => validateDocument(base('formula', {}) as any)).toThrow();
  });
});

describe('第五批镜型参数', () => {
  const base = (kind: string, params: any) => ({
    version: '1.0',
    source: { type: 'script' },
    project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
    tracks: [{ id: 't_video', type: 'video', z: 10 }],
    assets: {},
    items: [{ id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind, params }],
  });

  it('kinetic 至少一行', () => {
    expect(() => validateDocument(base('kinetic', { lines: [{ text: 'A' }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('kinetic', { lines: [] }) as any)).toThrow();
  });

  it('bignews 需要标题', () => {
    expect(() => validateDocument(base('bignews', { title: 'T' }) as any)).not.toThrow();
    expect(() => validateDocument(base('bignews', {}) as any)).toThrow();
  });

  it('diagram 需要中心 + 2–4 节点', () => {
    expect(() => validateDocument(base('diagram', { center: 'C', nodes: [{ label: 'a' }, { label: 'b' }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('diagram', { center: 'C', nodes: [{ label: 'a' }] }) as any)).toThrow();
  });

  it('wavespec 的 bars 有范围', () => {
    expect(() => validateDocument(base('wavespec', { bars: 40 }) as any)).not.toThrow();
    expect(() => validateDocument(base('wavespec', { bars: 2 }) as any)).toThrow();
  });

  it('rhythm 需要 2–3 行', () => {
    expect(() => validateDocument(base('rhythm', { rows: [{ label: 'a', beats: 4 }, { label: 'b', beats: 8 }] }) as any)).not.toThrow();
    expect(() => validateDocument(base('rhythm', { rows: [{ label: 'a', beats: 4 }] }) as any)).toThrow();
  });
});
