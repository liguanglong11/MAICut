import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { exportFcp7 } from './fcp7.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-fcp7-'));
const FFMPEG = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  mkdirSync(join(dir, 'assets/upload'), { recursive: true });
  mkdirSync(join(dir, 'assets/vo'), { recursive: true });
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=180x320:r=30:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', join(dir, 'assets/upload/src.mp4')]);
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '2', '-c:a', 'pcm_s16le', join(dir, 'assets/vo/vo.wav')]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const SRC = 'assets/upload/src.mp4';
const VO = 'assets/vo/vo.wav';

const doc = (over: any = {}): any => ({
  version: '1.0',
  meta: { title: '测试 & 片' },
  source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [
    { id: 't_video', type: 'video', z: 10 },
    { id: 't_sub', type: 'caption', z: 20 },
    { id: 't_voice', type: 'audio', z: 0 },
  ],
  assets: {
    src_x: { id: 'src_x', hash: 'x1234567', type: 'video', durationSec: 2, width: 180, height: 320, fps: 30, orientation: 'portrait', url: SRC, provenance: { source: 'upload', aiGenerated: false } },
    vo_x: { id: 'vo_x', hash: 'v1234567', type: 'audio', durationSec: 2, url: VO, provenance: { source: 'upload', aiGenerated: false } },
  },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind: 'talking', params: { src: SRC, sourceAssetId: 'src_x', sourceInSec: 0.5, startFromSec: 0.5 } },
    { id: 'c1', type: 'caption', track: 't_sub', from: 0, durationInFrames: 30, cues: [{ from: 0, to: 1, text: '不该出现在 XML 的字幕' }] },
    { id: 'a1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'vo_x', src: VO, trimIn: 0.2, volume: 1 },
  ],
  ...over,
});

describe('FCP7 XML 导出', () => {
  it('生成 xmeml，视频用原片入点，音频用 trimIn，不带字幕/特效', () => {
    const r = exportFcp7('doc_x', doc());
    expect(r.xml).toContain('<xmeml version="5">');
    expect(r.xml).toContain('<width>1080</width>');
    expect(r.xml).toContain('<pathurl>file://localhost/');
    expect(r.xml).toContain('src.mp4');
    expect(r.xml).toContain('<in>15</in>');
    expect(r.xml).toContain('<out>45</out>');
    expect(r.xml).toContain('<mediatype>audio</mediatype>');
    expect(r.xml).toContain('<in>6</in>');
    expect(r.xml).not.toContain('<text');
    expect(r.xml).not.toContain('<transitionitem');
    expect(r.xml).not.toContain('<effect');
    expect(r.stats).toMatchObject({ shots: 1, videoClips: 1, audioClips: 1, materialShots: 1, fallbackShots: 0, skippedShots: 0 });
    expect(r.warnings).toHaveLength(0);
  });

  it('标题做 XML 转义', () => {
    const r = exportFcp7('doc_x', doc());
    expect(r.xml).toContain('测试 &amp; 片');
  });

  it('原片缺失且无缓存 → 跳过并警告', () => {
    const d = doc();
    d.items[0].params.src = 'assets/upload/nope.mp4';
    d.items[0].params.sourceAssetId = 'missing';
    const r = exportFcp7('doc_x', d);
    expect(r.stats.skippedShots).toBe(1);
    expect(r.stats.videoClips).toBe(0);
    expect(r.warnings.some((w) => w.includes('XML 中跳过'))).toBe(true);
    expect(r.stats.audioClips).toBe(1);
  });

  it('卡片类无缓存 → 跳过并警告', () => {
    const d = doc();
    d.items[0].kind = 'bigword';
    d.items[0].params = { lines: [{ text: 'A' }] };
    const r = exportFcp7('doc_x', d);
    expect(r.stats.videoClips).toBe(0);
    expect(r.warnings.some((w) => w.includes('卡片类无缓存'))).toBe(true);
  });

  it('多条原声共用文件时仍各自保留 in 点', () => {
    const d = doc();
    d.items.push({ ...d.items[0], id: 's2', from: 30, params: { ...d.items[0].params } });
    d.items.push({ ...d.items[2], id: 'a2', from: 30, trimIn: 1.2 });
    const r = exportFcp7('doc_x', d);
    expect(r.xml.match(/<mediatype>audio<\/mediatype>/g)).toHaveLength(2);
    expect(r.xml).toContain('<in>6</in>');
    expect(r.xml).toContain('<in>36</in>');
  });
});
