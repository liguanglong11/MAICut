import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = mkdtempSync(join(tmpdir(), 'maicut-tpl-'));
import { TEMPLATES, applyTemplate, buildFromTemplate, getTemplate } from './library.js';
import { validateDocument } from '../schema/document.js';

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
  ],
});

beforeAll(() => {
  process.env.MAICUT_DATA = dataDir;
});

afterAll(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

describe('模板库', () => {
  it('至少 4 个片头 + 4 个片尾（含封面遮罩）', () => {
    expect(TEMPLATES.filter((t) => t.position === 'head').length).toBeGreaterThanOrEqual(4);
    expect(TEMPLATES.filter((t) => t.position === 'tail').length).toBeGreaterThanOrEqual(4);
    expect(TEMPLATES.some((t) => t.bg === 'auto')).toBe(true);
  });

  it('封面模板带背景图（素材库有静帧时）', () => {
    const item = buildFromTemplate(getTemplate('head-cover')!, undefined, 30, 'assets/still/x.jpg') as any;
    expect(item.params.bg).toBe('assets/still/x.jpg');
    expect(item.params.variant).toBe('center');
  });

  it('模板参数能过 schema', () => {
    for (const t of TEMPLATES) {
      const item = buildFromTemplate(t, undefined, 30);
      const d = { ...doc(), items: [item] };
      expect(() => validateDocument(d as any)).not.toThrow();
    }
  });

  it('应用片头：插到 0，内容右移', () => {
    const r = applyTemplate(doc(), 'head-center');
    const v = (r.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
    expect(v[0].params.variant).toBe('center');
    expect(v[1].from).toBe(90);
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('应用片尾：追加在末尾', () => {
    const r = applyTemplate(doc(), 'tail-minimal');
    const v = (r.doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
    expect(v[v.length - 1].from).toBe(90);
    expect(v[v.length - 1].params.variant).toBe('minimal');
  });

  it('模板自带音效：片头 chime 落在 t_sfx', () => {
    const r = applyTemplate(doc(), 'head-center');
    const audio = (r.doc.items as any[]).find((i: any) => i.track === 't_sfx');
    expect(audio).toBeTruthy();
    expect(audio.src).toMatch(/^assets\/sfx\//);
    expect((r.doc.assets as any)[audio.assetId].type).toBe('audio');
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('可覆盖标题', () => {
    const item = buildFromTemplate(getTemplate('head-bar')!, '自定义标题', 30) as any;
    expect(item.params.title).toBe('自定义标题');
  });
});
