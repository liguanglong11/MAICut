import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateAvatarShots } from './generate.js';
import type { LipSyncProvider } from '../ai/lipsync.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-avgen-'));
const prevData = process.env.MAICUT_DATA;
const avatarFile = join(dir, 'avatar.mp4');
const audioFile = join(dir, 'voice.wav');
let creates = 0;
const seenImages: string[] = [];
const provider: LipSyncProvider = {
  id: 'fake', label: 'Fake', pricePerMinUsd: 1,
  async create({ imageFile }) { creates += 1; seenImages.push(imageFile); return { taskId: 't1' }; },
  async poll() { return { status: 'done', video: readFileSync(avatarFile), costUsd: 0.1 }; },
};

const doc = (): any => ({
  version: '1.0', source: { type: 'avatar' },
  project: {
    aspect: '9:16', width: 1080, height: 1920, fps: 30,
    avatar: { assetId: 'av_src', consentId: 'c1', provider: 'fake', policy: { mode: 'head-tail', maxLipSyncSec: 20, headCount: 1, tailCount: 1 } },
  },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_voice', type: 'audio', z: 0 }],
  assets: { av_src: { id: 'av_src', hash: 'av123456', type: 'video', durationSec: 30, url: avatarFile } },
  items: [
    { id: 's1', type: 'composite', track: 't_video', from: 0, durationInFrames: 150, kind: 'talking', params: { src: avatarFile, lipSync: true, avatarAssetId: 'av_src', startFromSec: 2, clipDurSec: 5 } },
    { id: 's2', type: 'composite', track: 't_video', from: 150, durationInFrames: 150, kind: 'talking', params: { src: avatarFile, lipSync: false, avatarAssetId: 'av_src' } },
    { id: 'a1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 150, assetId: 'vo', src: audioFile, trimIn: 0 },
    { id: 'a2', type: 'audio', track: 't_voice', from: 150, durationInFrames: 150, assetId: 'vo', src: audioFile, trimIn: 5 },
  ],
});

beforeAll(() => {
  process.env.MAICUT_DATA = join(dir, 'data');
  mkdirSync(join(dir, 'data'), { recursive: true });
  const ffmpeg = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=160x90:r=30:d=5', '-t', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', avatarFile]);
  writeFileSync(audioFile, Buffer.from('voice-wav'));
});
afterAll(() => {
  if (prevData == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prevData;
  rmSync(dir, { recursive: true, force: true });
});

describe('P10 逐镜口型生成', () => {
  it('只生成 lipSync=true 的镜，写资产并回填 src', async () => {
    const r = await generateAvatarShots(doc(), { provider, pollIntervalMs: 0, sleep: async () => {} });
    expect(r.generated).toBe(1);
    expect(r.failed).toBe(0);
    expect(r.costUsd).toBeCloseTo(0.1);
    expect(r.changed).toEqual(['s1']);
    expect(seenImages.at(-1)).not.toBe(avatarFile);
    const s1 = r.doc.items.find((i: any) => i.id === 's1') as any;
    expect(s1.params.src).toMatch(/^assets\/avatar\//);
    expect(s1.params.generatedAssetId).toMatch(/^lip_/);
    expect(s1.params.startFromSec).toBe(0);
    expect((r.doc.assets as any)[s1.params.generatedAssetId].provenance.enhancedBy).toBe('fake');
    const s2 = r.doc.items.find((i: any) => i.id === 's2') as any;
    expect(s2.params.src).toBe(avatarFile);
  });

  it('同参数第二次命中缓存，不再调用供应商', async () => {
    const first = await generateAvatarShots(doc(), { provider, pollIntervalMs: 0, sleep: async () => {} });
    const before = creates;
    const second = await generateAvatarShots(first.doc, { provider, pollIntervalMs: 0, sleep: async () => {} });
    expect(creates).toBe(before);
    expect(second.generated).toBe(1);
  });

  it('音频缺失时跳过并警告', async () => {
    const d = doc();
    d.items = d.items.filter((i: any) => i.id !== 'a1');
    const r = await generateAvatarShots(d, { provider, pollIntervalMs: 0, sleep: async () => {} });
    expect(r.generated).toBe(0);
    expect(r.failed).toBe(1);
    expect(r.warnings.join(' ')).toContain('缺少音频');
  });
});
