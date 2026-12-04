import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDoc, __resetStore } from '../server/store.js';
import { putAsset } from '../assets/store.js';
import { cancelEnhanceJob, getEnhanceJob, startEnhanceBatch } from './jobs.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-enh-job-'));
const prev = process.env.MAICUT_DATA;
const ffmpeg = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wait = async (id: string) => {
  for (let i = 0; i < 100; i++) { const j = getEnhanceJob(id); if (j && ['done', 'failed', 'canceled'].includes(j.status)) return j; await sleep(50); }
  return getEnhanceJob(id)!;
};

const doc = (url: string) => ({
  version: '1.0', source: { type: 'talking' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_voice', type: 'audio', z: 0 }],
  assets: {
    a1: { id: 'a1', hash: 'a1234567', type: 'audio', durationSec: 1, url, provenance: { source: 'upload', aiGenerated: false } },
    a2: { id: 'a2', hash: 'a2234567', type: 'audio', durationSec: 1, url, provenance: { source: 'upload', aiGenerated: false } },
  },
  items: [
    { id: 'b1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 30, assetId: 'a1', src: url },
    { id: 'b2', type: 'audio', track: 't_voice', from: 30, durationInFrames: 30, assetId: 'a2', src: url },
  ],
});

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  __resetStore();
  const wav = join(dir, 'src.wav');
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=duration=1:amplitude=0.02', '-ar', '48000', '-ac', '1', wav]);
  const put = putAsset(readFileSync(wav), 'vo', 'wav');
  (globalThis as any).__src = put.src;
});
afterAll(() => {
  if (prev == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prev;
  rmSync(dir, { recursive: true, force: true });
});

describe('P8 批量增强任务', () => {
  it('后台串行处理两个资产，逐项落版本', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    const job = startEnhanceBatch(entry.id, ['a1', 'a2'], ['denoise', 'loudnorm'], false, 1);
    const done = await wait(job.id);
    expect(done.status).toBe('done');
    expect(done.done).toBe(2);
    expect(done.failed).toBe(0);
    expect(done.version).toBeGreaterThan(1);
    expect(done.results.every((r) => r.ok)).toBe(true);
  });

  it('取消后停止后续资产', async () => {
    const entry = createDoc(doc((globalThis as any).__src) as any);
    const job = startEnhanceBatch(entry.id, ['a1', 'a2'], ['denoise'], false, 1);
    expect(cancelEnhanceJob(job.id)).toBe(true);
    const done = await wait(job.id);
    expect(done.status).toBe('canceled');
  });
});
