import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addTransitionSfx } from './transition-sfx.js';
import { validateDocument } from '../schema/document.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-tsfx-'));
beforeAll(() => { process.env.MAICUT_DATA = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
    { id: 's3', type: 'composite', track: 't_video', from: 180, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'C' }] } },
  ],
});

describe('转场音效', () => {
  it('每个切点加一条 whoosh（提前 0.15s）', () => {
    const r = addTransitionSfx(doc());
    const sfx = (r.doc.items as any[]).filter((i) => i.track === 't_sfx').sort((a, b) => a.from - b.from);
    expect(sfx).toHaveLength(2);
    expect(sfx[0].from).toBe(90 - Math.round(0.15 * 30));
    expect(sfx[1].from).toBe(180 - Math.round(0.15 * 30));
    expect(() => validateDocument(r.doc)).not.toThrow();
  });

  it('重复调用不重复添加', () => {
    const r1 = addTransitionSfx(doc());
    const r2 = addTransitionSfx(r1.doc);
    expect(r2.added).toBe(0);
    expect((r2.doc.items as any[]).filter((i) => i.track === 't_sfx')).toHaveLength(2);
  });

  it('已有片头音效的切点附近不叠加', () => {
    const d = doc();
    d.tracks.push({ id: 't_sfx', type: 'audio', z: 0 });
    d.items.push({ id: 'head_sfx', type: 'audio', track: 't_sfx', from: 85, durationInFrames: 15, assetId: 'x' });
    d.assets.x = { id: 'x', hash: 'deadbeef00', type: 'audio', durationSec: 0.5, provenance: { source: 'library', aiGenerated: false } };
    const r = addTransitionSfx(d);
    const near = (r.doc.items as any[]).filter((i) => i.track === 't_sfx' && Math.abs(i.from - 90) < 20);
    expect(near).toHaveLength(1);
  });
});
