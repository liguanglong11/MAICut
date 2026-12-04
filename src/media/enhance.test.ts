import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audioEnhanceFilters, enhanceAudioFile, noiseFloorDb, stabilizeVideo } from './enhance.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-enhance-'));
const ffmpeg = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
const probe = (f: string) => execFileSync(join(process.cwd(), 'bin/ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f], { encoding: 'utf8' }).trim();

beforeAll(() => {
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-f', 'lavfi', '-i', 'anoisesrc=duration=2:amplitude=0.02', '-filter_complex', '[0:a][1:a]amix=inputs=2', '-ar', '48000', '-ac', '1', join(dir, 'noise.wav')]);
  execFileSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=30:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'shaky.mp4')]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('P8 本地增强', () => {
  it('音频滤镜链含降噪/响度，输出时长不变', () => {
    const filters = audioEnhanceFilters();
    expect(filters.join(',')).toContain('afftdn');
    expect(filters.join(',')).toContain('loudnorm');
    expect(audioEnhanceFilters({ eq: true }).join(',')).toContain('equalizer');
    const out = join(dir, 'clean.wav');
    enhanceAudioFile(join(dir, 'noise.wav'), out);
    expect(Number(probe(out))).toBeCloseTo(2, 1);
  });

  it('噪声底可测', () => {
    const v = noiseFloorDb(join(dir, 'noise.wav'));
    expect(v).toBeTypeOf('number');
    expect(v).toBeLessThan(0);
  });

  it('vidstab 两遍防抖输出可探测', () => {
    const out = join(dir, 'stab.mp4');
    stabilizeVideo(join(dir, 'shaky.mp4'), out);
    expect(Number(probe(out))).toBeCloseTo(2, 1);
  });
});
