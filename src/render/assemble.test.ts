import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { TRANSITION_TYPES } from '../timeline/transition.js';
import { XFADE_MAP, xfadeName } from './assemble.js';

const FFMPEG = existsSync(join(process.cwd(), 'bin/ffmpeg')) ? join(process.cwd(), 'bin/ffmpeg') : 'ffmpeg';

describe('P4 转场补齐', () => {
  it('25 种类型（含 none）都有 xfade 映射', () => {
    expect(TRANSITION_TYPES).toHaveLength(25);
    for (const t of TRANSITION_TYPES) expect(XFADE_MAP[t], t).toBeTruthy();
    expect(xfadeName('pinwheel')).toBe('radial');
    expect(xfadeName('burn')).toBe('fadeblack');
    expect(xfadeName('ripple')).toBe('hblur');
    expect(xfadeName('bookFlip')).toBe('hlslice');
    expect(xfadeName('crossWarp')).toBe('dissolve');
    expect(xfadeName('swap')).toBe('coverleft');
  });

  it('映射名都在本机 ffmpeg xfade 支持列表里', () => {
    const help = execFileSync(FFMPEG, ['-hide_banner', '-h', 'filter=xfade'], { encoding: 'utf8' });
    for (const name of new Set(Object.values(XFADE_MAP))) {
      expect(help).toContain(` ${name} `);
    }
  });
});
