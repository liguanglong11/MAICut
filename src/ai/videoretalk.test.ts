import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planVideoRetalkChunks, videoretalkProvider } from './videoretalk.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-vr-'));
const FFMPEG = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
const audio = join(dir, 'short.wav');
const video = join(dir, 'v.mp4');

beforeAll(() => {
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '1', '-c:a', 'pcm_s16le', audio]);
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=640x640:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', video]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('P10 VideoRetalk 约束', () => {
  it('音频 <2s 在提交前拒绝（不产生外网请求）', async () => {
    await expect(videoretalkProvider.create({ imageFile: video, audioFile: audio, consentId: 'c1' })).rejects.toThrow(/>2s/);
  });
});

describe('VideoRetalk 分段计划', () => {
  it('3 分钟切两段；末段太短并入前段', () => {
    expect(planVideoRetalkChunks(180)).toEqual([{ start: 0, end: 100 }, { start: 100, end: 180 }]);
    expect(planVideoRetalkChunks(201)).toEqual([{ start: 0, end: 100 }, { start: 100, end: 201 }]);
    expect(planVideoRetalkChunks(121)).toEqual([{ start: 0, end: 100 }, { start: 100, end: 121 }]);
    expect(planVideoRetalkChunks(100)).toEqual([{ start: 0, end: 100 }]);
  });
});
