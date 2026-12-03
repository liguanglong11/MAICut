/**
 * 模板音效（确定性生成，不依赖外部素材）
 *
 * chime：片头提示音；whoosh：片尾收尾音。
 * 用 ffmpeg lavfi 合成，写进内容寻址资产库（同参数同 hash，可复用）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { putAsset } from '../assets/store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';

export type SfxKind = 'chime' | 'whoosh';

const RECIPES: Record<SfxKind, string[]> = {
  chime: [
    '-f', 'lavfi', '-i', 'sine=frequency=1046:duration=0.7',
    '-af', 'afade=t=in:st=0:d=0.02,afade=t=out:st=0.15:d=0.55,volume=0.45',
  ],
  whoosh: [
    '-f', 'lavfi', '-i', 'anoisesrc=d=0.6:c=pink:a=0.5',
    '-af', 'highpass=f=300,lowpass=f=4000,afade=t=in:st=0:d=0.15,afade=t=out:st=0.25:d=0.35,volume=0.35',
  ],
};

const cache = new Map<SfxKind, { src: string; file: string; durationSec: number }>();

export function ensureSfx(kind: SfxKind): { src: string; file: string; durationSec: number } {
  const hit = cache.get(kind);
  if (hit) return hit;
  const dir = mkdtempSync(join(tmpdir(), 'sfx-'));
  const out = join(dir, `${kind}.wav`);
  try {
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...RECIPES[kind], '-ar', '48000', out]);
    const dur = Number(
      execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', out], { encoding: 'utf8' }).trim(),
    );
    const put = putAsset(readFileSync(out), 'sfx', 'wav');
    const res = { src: put.src, file: put.file, durationSec: Number.isFinite(dur) ? dur : 0.6 };
    cache.set(kind, res);
    return res;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
