import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bakeLookClip, lookFilters } from './grade.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-grade-'));
const FFMPEG = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(process.cwd(), 'bin/ffprobe')) ? join(process.cwd(), 'bin/ffprobe') : 'ffprobe';
let src = '';

beforeAll(() => {
  src = join(dir, 'src.mp4');
  execFileSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=160x90:r=30:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', src]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('P7 Look 烘焙', () => {
  it('ffmpeg 滤镜：曝光/对比/饱和', () => {
    const f = lookFilters({ exposure: 0.5, contrast: 1.2, saturation: 0.8 });
    expect(f).toContain('lutrgb');
    expect(f).toContain('eq=contrast=1.200:saturation=0.800');
  });

  it('烘焙出片段，缓存命中同一路径', () => {
    const look = { exposure: 0.5, contrast: 1.1, saturation: 1.2 };
    const a = bakeLookClip(src, { inSec: 0.2, durSec: 1, look });
    expect(existsSync(a)).toBe(true);
    const dur = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', a], { encoding: 'utf8' }).trim());
    expect(Math.abs(dur - 1) < 0.15).toBe(true);
    const b = bakeLookClip(src, { inSec: 0.2, durSec: 1, look });
    expect(b).toBe(a);
  });

  it('LUT 缺失时明确报错', () => {
    expect(() => bakeLookClip(src, { inSec: 0, durSec: 1, look: { lut: 'assets/lut/nope.cube', exposure: 0, contrast: 1, saturation: 1 } })).toThrow(/LUT 不存在/);
  });

  it('LUT .cube 可烘焙', () => {
    const lut = join(dir, 'tint.cube');
    writeFileSync(lut, `TITLE "tint"\nLUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n`);
    const out = bakeLookClip(src, { inSec: 0, durSec: 0.5, look: { lut, exposure: 0, contrast: 1, saturation: 1 } });
    expect(existsSync(out)).toBe(true);
  });
});
