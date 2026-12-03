import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCfg } from './draft.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-jy-'));
beforeAll(() => { process.env.MAICUT_DATA = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const doc = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
    { id: 't_voice', type: 'audio', z: 0 },
  ],
  assets: {},
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 's2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '第一句' }] },
    { id: 'c2', type: 'caption', track: 't_sub', from: 90, durationInFrames: 90, cues: [{ from: 0, to: 3, text: '第二句' }] },
    { id: 'a1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 90, assetId: 'x', src: 'vo/s01.wav' },
  ],
});

describe('剪映草稿', () => {
  it('cfg：镜头、字幕、配音', () => {
    const { cfg, shots, warnings } = buildCfg(doc());
    expect(shots).toHaveLength(2);
    expect(shots[0].narration).toBe('第一句');
    expect(shots[1].narration).toBe('第二句');
    expect(cfg.project).toEqual({ width: 1080, height: 1920 });
    expect(cfg.audio.voiceover).toHaveLength(1);
    expect(warnings.length).toBeGreaterThan(0); // 无缓存片段 → 黑底占位提示
  });

  it('双语字幕带样式进草稿', () => {
    const d = doc();
    d.items[2].cues = [{ from: 0, to: 3, text: '第一句', textEn: 'First line' }];
    d.items[2].style = { sizePct: 0.07, color: '#FF0000', align: 'left', strokePct: 0.005, strokeColor: '#000000' };
    const { shots } = buildCfg(d);
    expect(shots[0].narration).toBe('第一句');
    expect(shots[0].narrationEn).toBe('First line');
    expect(shots[0].subSize).toBe(Math.round(0.07 * 1080));
    expect(shots[0].subColor).toBe('#FF0000');
    expect(shots[0].subStroke).toBeCloseTo(0.005 * 1080);
    expect(shots[0].subBg).toBeNull();
  });

  it('高亮词拆成多段样式', () => {
    const d = doc();
    d.items[2].cues = [{ from: 0, to: 3, text: '涨了30%，很猛', highlights: ['30%'] }];
    const { shots } = buildCfg(d);
    const runs = shots[0].narrationRuns;
    expect(runs.map((r: any) => r.text)).toEqual(['涨了', '30%', '，很猛']);
    expect(runs[1].color).toBe('#3DFF7C');
  });

  it('卡拉 OK 逐词覆盖进草稿', () => {
    const d = doc();
    d.items[2].karaoke = true;
    d.items[2].cues = [{ from: 0, to: 3, text: '逐字变色', words: [
      { w: '逐字', from: 0, to: 0.5 }, { w: '变色', from: 0.5, to: 1 },
    ] }];
    const { shots } = buildCfg(d);
    expect(shots[0].karaoke).toBe(true);
    expect(shots[0].words.map((w: any) => w.w)).toEqual(['逐字', '变色']);
    expect(shots[0].words[1].from).toBeCloseTo(0.5);
  });

  it('字幕背景条进草稿', () => {
    const d = doc();
    d.items[2].style = { sizePct: 0.06, bgColor: '#3DFF7C', bgOpacity: 0.5, bgRadius: 0.2 };
    const { shots } = buildCfg(d);
    expect(shots[0].subBg).toMatchObject({ color: '#3DFF7C', alpha: 0.5 });
  });

  it('黑底占位也能生成 PNG', () => {
    const { assets } = buildCfg(doc());
    expect(assets['shot_0.png']).toBeInstanceOf(Buffer);
    expect(assets['shot_0.png'].length).toBeGreaterThan(100);
  });
});
