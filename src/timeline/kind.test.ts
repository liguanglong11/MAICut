import { describe, expect, it } from 'vitest';
import { changeKind, defaultParamsFor } from './kind.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_bg', type: 'video', z: 5 },
  ],
  assets: { a1: { id: 'a1', hash: 'deadbeef00', type: 'video' } },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: '房租占60%，人工30%' }] } },
    { id: 'bg1', type: 'video', track: 't_bg', from: 0, durationInFrames: 90, assetId: 'a1', src: 'assets/still/x.jpg' },
  ],
});

describe('手动切换镜型', () => {
  it('bigword → chart：自动生成 series', () => {
    const r = changeKind(doc(), 's1', 'chart');
    const it = (r.doc.items as any[])[0];
    expect(it.kind).toBe('chart');
    expect(it.params.series.length).toBeGreaterThan(0);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('bigword → slide：条目从卡文拆', () => {
    const r = changeKind(doc(), 's1', 'slide');
    const it = (r.doc.items as any[])[0];
    expect(it.kind).toBe('slide');
    expect(it.params.items.length).toBeGreaterThanOrEqual(2);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('有背景图才能切 still_kenburns', () => {
    expect(() => changeKind(doc(), 's1', 'still_kenburns')).not.toThrow();
    const noBg = doc();
    noBg.items = noBg.items.filter((i: any) => i.id !== 'bg1');
    expect(() => changeKind(noBg, 's1', 'still_kenburns')).toThrow(/背景图/);
  });

  it('显式 params 优先', () => {
    const r = changeKind(doc(), 's1', 'chart', { series: [{ label: 'X', value: 9 }], type: 'line' });
    expect((r.doc.items as any[])[0].params.series[0]).toEqual({ label: 'X', value: 9 });
  });

  it('默认参数能过 schema（逐个 kind）', () => {
    const kinds = ['bigword', 'title', 'kinetic', 'bignews', 'reveal', 'slide', 'timeline', 'datacard', 'chart', 'stat', 'formula', 'compare', 'diagram', 'fontspec', 'wavespec', 'rhythm', 'still_kenburns'];
    for (const k of kinds) {
      const r = changeKind(doc(), 's1', k);
      expect(() => validateDocument(r.doc)).not.toThrow();
    }
  });
});

describe('口播与画中画', () => {
  it('切换到 talking/pip 有合法默认参数', () => {
    for (const kind of ['talking', 'pip']) {
      const r = changeKind(doc(), 's1', kind as any);
      const it = (r.doc.items as any[])[0];
      expect(it.kind).toBe(kind);
      expect(() => validateDocument(r.doc)).not.toThrow();
      expect(defaultParamsFor(kind as any, '测试文案')).toBeTruthy();
    }
  });

  it('talking 可设视频源与压暗', () => {
    const r = changeKind(doc(), 's1', 'talking' as any);
    const it = (r.doc.items as any[])[0];
    it.params = { src: 'assets/video/x.mp4', fit: 'cover', dim: 0.2 };
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
});
