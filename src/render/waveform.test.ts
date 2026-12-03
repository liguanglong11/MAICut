import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { computeWaveform } from './waveform.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const dir = mkdtempSync(join(tmpdir(), 'maicut-wave-'));
beforeAll(() => { process.env.MAICUT_DATA = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const doc = (src: string): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_voice', type: 'audio', z: 0 }],
  assets: {},
  items: [
    { id: 'a1', type: 'audio', track: 't_voice', from: 0, durationInFrames: 60, assetId: 'x', src },
  ],
});

describe('波形', () => {
  it('正弦波有峰值，静音为 0', () => {
    // 素材：写进 data/assets/wav/
    const wavDir = join(dir, 'assets', 'wav');
    execFileSync('mkdir', ['-p', wavDir]);
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-ac', '1', '-ar', '8000', join(wavDir, 'sine.wav')]);
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '2', join(wavDir, 'silent.wav')]);

    const loud = computeWaveform(doc('assets/wav/sine.wav'), 60);
    const quiet = computeWaveform(doc('assets/wav/silent.wav'), 60);
    expect(Math.max(...loud)).toBeGreaterThan(0.1);
    expect(Math.max(...quiet)).toBeLessThan(0.01);
  });

  it('桶数正确', () => {
    expect(computeWaveform(doc('assets/wav/none.wav'), 24)).toHaveLength(24);
  });
});
