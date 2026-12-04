import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enhanceDocAsset } from './asset.js';
import { putAsset } from '../assets/store.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-enh-asset-'));
const prev = process.env.MAICUT_DATA;
const ffmpeg = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
let cloud: any;

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  const wav = join(dir, 'noise.wav');
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=duration=2:amplitude=0.02', '-ar', '48000', '-ac', '1', wav]);
  const put = putAsset(require('node:fs').readFileSync(wav), 'vo', 'wav');
  cloud = put;
});
afterAll(() => {
  if (prev == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prev;
  rmSync(dir, { recursive: true, force: true });
});

const doc = (): any => ({
  version: '1.0', source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_voice', type: 'audio', z: 0 }],
  assets: { a1: { id: 'a1', hash: 'a1234567', type: 'audio', durationSec: 2, url: cloud.src, provenance: { source: 'upload', aiGenerated: false } } },
  items: [{ id: 'vo1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 60, assetId: 'a1', src: cloud.src }],
});

describe('P8 资产增强 API 逻辑', () => {
  it('A/B 默认不改引用，新资产带 derivedFrom/enhancements', () => {
    const r = enhanceDocAsset(doc(), 'a1', ['denoise', 'loudnorm']);
    expect(r.src).toMatch(/^assets\/enhanced\//);
    expect(r.doc.assets[r.assetId].provenance.enhancements).toEqual(['audio:afftdn', 'audio:loudnorm']);
    expect(r.doc.assets[r.assetId].provenance.derivedFrom).toBe('a1');
    expect((r.doc.items as any[])[0].assetId).toBe('a1');
    expect(r.metrics?.noiseFloorBeforeDb).toBeTypeOf('number');
  });

  it('视频增强返回 SSIM，replace 更新 composite src', () => {
    const v = join(dir, 'v.mp4');
    execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=30:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', v]);
    const put = putAsset(require('node:fs').readFileSync(v), 'video', 'mp4');
    const d: any = doc();
    d.assets.v1 = { id: 'v1', hash: 'v1234567', type: 'video', durationSec: 1, url: put.src, width: 320, height: 240, provenance: { source: 'upload', aiGenerated: false } };
    d.items = [{ id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 30, kind: 'broll', params: { src: put.src } }];
    const r = enhanceDocAsset(d, 'v1', ['denoise'], { replace: true });
    expect(r.metrics?.videoSsim).toBeTypeOf('number');
    expect((r.doc.items as any[])[0].params.src).toBe(r.src);
    expect(r.doc.assets.v1).toBeTruthy();
  });

  it('replace=true 替换 audio item 引用，保留原资产', () => {
    const r = enhanceDocAsset(doc(), 'a1', ['denoise', 'loudnorm'], { replace: true });
    const it: any = (r.doc.items as any[])[0];
    expect(it.assetId).toBe(r.assetId);
    expect(it.src).toBe(r.src);
    expect(r.doc.assets.a1).toBeTruthy();
  });
});
