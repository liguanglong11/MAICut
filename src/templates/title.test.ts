import { describe, expect, it } from 'vitest';
import { addTemplate, buildTemplate } from './title.js';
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
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: 'A' }] },
  ],
});

describe('片头片尾模板', () => {
  it('模板形状：title 镜型 + 3 秒', () => {
    const t = buildTemplate('head', {}, 30) as any;
    expect(t.kind).toBe('title');
    expect(t.durationInFrames).toBe(90);
    expect(t.params.kicker).toBe('MAICut');
  });

  it('片头插到 0，所有内容右移', () => {
    const r = addTemplate(doc(), 'head', { title: '新标题' });
    const v = (r.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
    expect(v.map((i) => [i.id, i.from])).toEqual([
      ['head', 0],
      ['s1', 90],
      ['s2', 180],
    ]);
    const c1 = (r.doc.items as any[]).find((i) => i.id === 'c1');
    expect(c1.from).toBe(90);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('片尾追加在总时长之后', () => {
    const r = addTemplate(doc(), 'tail', { title: '下期见' });
    const v = (r.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
    expect(v[v.length - 1].from).toBe(180);
    expect(v[v.length - 1].kind).toBe('title');
    expect(() => validateDocument(r.doc)).not.toThrow();
  });
});
