import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildCfg, exportJianying } from './draft.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-jy-'));
const FFMPEG = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
const require = createRequire(import.meta.url);
const { build } = require('./jianying/jianying.cjs');

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  mkdirSync(join(dir, 'assets/upload'), { recursive: true });
  mkdirSync(join(dir, 'assets/vo'), { recursive: true });
  const mk = (name: string, size: string, sec = 2) => {
    execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=red:s=${size}:r=30:d=${sec}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', join(dir, 'assets/upload', name)]);
  };
  mk('src.mp4', '360x640');
  mk('land.mp4', '640x360');
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '2', '-c:a', 'pcm_s16le', join(dir, 'assets/vo/vo.wav')]);
});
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

/* ---------- P2：素材类镜头导出原始段 ---------- */

const talkingDoc = (kind = 'talking', params: any = {}) => ({
  version: '1.0',
  source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
    { id: 't_voice', type: 'audio', z: 0 },
  ],
  assets: {
    src_x: { id: 'src_x', hash: 'x1234567', type: 'video', durationSec: 2, width: 360, height: 640, fps: 30, orientation: 'portrait', url: 'assets/upload/src.mp4', provenance: { source: 'upload', aiGenerated: false } },
    vo_x: { id: 'vo_x', hash: 'v1234567', type: 'audio', durationSec: 2, url: 'assets/vo/vo.wav', provenance: { source: 'upload', aiGenerated: false } },
  },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind, params: { src: 'assets/upload/src.mp4', sourceAssetId: 'src_x', sourceInSec: 0.5, startFromSec: 0.5, ...params } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 30, cues: [{ from: 0, to: 1, text: '一句话' }] },
    { id: 'a1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'vo_x', src: 'assets/vo/vo.wav', trimIn: 0.75, volume: 1 },
  ],
} as any);

describe('P2 原始素材段', () => {
  it('talking：用原片、入点、静音画面声', () => {
    const { shots, warnings } = buildCfg(talkingDoc());
    const s = shots[0];
    expect(s.materialVideo).toBe(true);
    expect(s.video).toMatch(/^src_/);
    expect(s.videoInSec).toBeCloseTo(0.5);
    expect(s.sourceDurSec).toBeCloseTo(2, 1);
    expect(s.volume).toBe(0); // 有配音轨 → 画面声静音
    expect(warnings.some((w) => w.includes('回退'))).toBe(false);
  });

  it('只给 sourceAssetId 也能解析原片', () => {
    const d = talkingDoc();
    delete d.items[0].params.src;
    const { shots } = buildCfg(d);
    expect(shots[0].materialVideo).toBe(true);
    expect(shots[0].videoInSec).toBeCloseTo(0.5);
  });

  it('pip / broll 同样走原始段', () => {
    for (const kind of ['pip', 'broll']) {
      const { shots } = buildCfg(talkingDoc(kind));
      expect(shots[0].materialVideo).toBe(true);
    }
  });

  it('原片缺失 → 回退占位并警告', () => {
    const { shots, warnings } = buildCfg(talkingDoc('talking', { src: 'assets/upload/nope.mp4', sourceAssetId: 'missing' }));
    expect(shots[0].materialVideo).toBe(false);
    expect(shots[0].img).toBeTruthy();
    expect(warnings.some((w) => w.includes('原始素材文件不存在'))).toBe(true);
  });

  it('入点+片段超过原片时长 → 回退并警告', () => {
    const { shots, warnings } = buildCfg(talkingDoc('talking', { sourceInSec: 1.5, startFromSec: 1.5 }));
    expect(shots[0].materialVideo).toBe(false);
    expect(warnings.some((w) => w.includes('素材时长不足'))).toBe(true);
  });

  it('画幅比例不一致 → 生成项目画幅适配代理', () => {
    const d = talkingDoc();
    d.items[0].params.src = 'assets/upload/land.mp4';
    const { shots, warnings } = buildCfg(d);
    expect(shots[0].materialVideo).toBe(true);
    expect(shots[0].videoW / shots[0].videoH).toBeCloseTo(1080 / 1920, 2);
    expect(warnings.some((w) => w.includes('画幅适配代理'))).toBe(true);
  });

  it('配音 trimIn 透传到草稿', () => {
    const { cfg } = buildCfg(talkingDoc());
    expect(cfg.audio.voiceover[0].inSec).toBeCloseTo(0.75);
  });

  it('多句共用同一原声 wav 时只入包一次，但入点各自生效', async () => {
    const d = talkingDoc();
    d.items.push({ ...d.items[0], id: 's2', from: 30, params: { ...d.items[0].params } });
    d.items.push({ ...d.items[1], id: 'c2', from: 30, cues: [{ ...d.items[1].cues[0] }] });
    d.items.push({ ...d.items[2], id: 'a2', from: 30, durationInFrames: 30, trimIn: 1.2 });
    const { cfg, assets } = buildCfg(d);
    expect(cfg.audio.voiceover).toHaveLength(2);
    expect(cfg.audio.voiceover[0].file).toBe(cfg.audio.voiceover[1].file);
    expect(Object.keys(assets).filter((k) => k.endsWith('.wav'))).toHaveLength(1);
    const result = await build(cfg, { assets, name: 'T2', draftId: 'TEST2' });
    const content = result.files.find((f: any) => f.name.endsWith('draft_content.json'));
    const json = JSON.parse(content.data.toString('utf8'));
    const starts = json.tracks.find((t: any) => t.type === 'audio').segments.map((sg: any) => sg.source_timerange.start).sort((a: number, b: number) => a - b);
    expect(starts).toEqual([750000, 1200000]);
  });

  it('剪映 segment：视频入点/静音、音频 trimIn 生效', async () => {
    const { cfg, assets } = buildCfg(talkingDoc());
    const result = await build(cfg, { assets, name: 'T', draftId: 'TEST' });
    const content = result.files.find((f: any) => f.name.endsWith('draft_content.json'));
    const json = JSON.parse(content.data.toString('utf8'));
    const vseg = json.tracks.find((t: any) => t.type === 'video').segments[0];
    expect(vseg.source_timerange.start).toBe(500000);
    expect(vseg.volume).toBe(0);
    const aseg = json.tracks.find((t: any) => t.type === 'audio').segments[0];
    expect(aseg.source_timerange.start).toBe(750000);
  });
});

describe('P2 打包', () => {
  it('exportJianying 出 zip，并统计原始段', async () => {
    const r = await exportJianying('doc_test', talkingDoc());
    expect(r.zip.length).toBeGreaterThan(1000);
    expect(r.stats.materialShots).toBe(1);
    expect(r.stats.fallbackShots).toBe(0);
    expect(r.warnings).toHaveLength(0);
  });
});

describe('P4 字幕退场', () => {
  it('outAnim=fade → 剪映文本透明度关键帧', async () => {
    const d = talkingDoc();
    d.items[1].outAnim = 'fade';
    const { cfg, assets } = buildCfg(d);
    expect(cfg.shots[0].subOut).toBe('fade');
    const result = await build(cfg, { assets, name: 'T3', draftId: 'TEST3' });
    const content = result.files.find((f: any) => f.name.endsWith('draft_content.json'));
    const json = JSON.parse(content.data.toString('utf8'));
    const kfs = json.tracks
      .filter((t: any) => t.type === 'text')
      .flatMap((t: any) => t.segments)
      .flatMap((sg: any) => sg.common_keyframes ?? []);
    expect(kfs.some((k: any) => k.property_type === 'KFTypeAlpha')).toBe(true);
  });

  it('没有 outAnim 时不写退场关键帧', async () => {
    const { cfg, assets } = buildCfg(talkingDoc());
    const result = await build(cfg, { assets, name: 'T4', draftId: 'TEST4' });
    const content = result.files.find((f: any) => f.name.endsWith('draft_content.json'));
    const json = JSON.parse(content.data.toString('utf8'));
    const kfs = json.tracks
      .filter((t: any) => t.type === 'text')
      .flatMap((t: any) => t.segments)
      .flatMap((sg: any) => sg.common_keyframes ?? []);
    expect(kfs.some((k: any) => k.property_type === 'KFTypeAlpha')).toBe(false);
  });
});

describe('P7 Look 导出烘焙', () => {
  it('project.look → 烘焙素材段；mask 导出警告', () => {
    const d = talkingDoc();
    d.project.look = { exposure: 0.5, contrast: 1.1, saturation: 1.2 };
    d.items[0].mask = { shape: 'rect', x: 0.1, y: 0.1, w: 0.8, h: 0.8, featherPct: 0, invert: false };
    const { shots, warnings, assets } = buildCfg(d);
    expect(shots[0].materialVideo).toBe(true);
    expect(shots[0].videoInSec).toBe(0); // 烘焙片段已裁剪
    expect(shots[0].sourceDurSec).toBeCloseTo(1, 1);
    expect(warnings.some((w) => w.includes('Look 已烘焙'))).toBe(true);
    expect(warnings.some((w) => w.includes('蒙版不在剪映导出'))).toBe(true);
    expect(Object.keys(assets).some((k) => k.startsWith('src_'))).toBe(true);
  });
});
