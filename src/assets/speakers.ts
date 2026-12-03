/**
 * 口播素材库（data/assets/video）
 *
 * 自动排镜（talking/pip）会按句子轮换这里的视频。
 * 支持从素材库 URL / 任意 http(s) 导入，或删除。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dataRoot, putAsset } from './store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
export const SPEAKER_DIR = () => join(dataRoot(), 'assets/video');

export type SpeakerAsset = { name: string; src: string; size: number; durationSec: number };

function probe(file: string): { durationSec: number; width?: number; height?: number } {
  try {
    const out = execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
    const j = JSON.parse(out);
    return { durationSec: Number(j.format?.duration ?? 0), width: j.streams?.[0]?.width, height: j.streams?.[0]?.height };
  } catch {
    return { durationSec: 0 };
  }
}

export function listSpeakers(): SpeakerAsset[] {
  const dir = SPEAKER_DIR();
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /\.(mp4|mov|m4v)$/i.test(n))
    .map((name) => {
      const file = join(dir, name);
      const st = statSync(file);
      return { name, src: `assets/video/${name}`, size: st.size, durationSec: probe(file).durationSec };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function importSpeaker(url: string): Promise<SpeakerAsset> {
  const u = /^https?:|^data:/.test(url) ? url : `http://127.0.0.1:8899/assets/${url.replace(/\.mp4$/i, '')}.mp4`;
  const r = await fetch(u);
  if (!r.ok) throw new Error(`下载失败：${r.status} ${u}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1024) throw new Error('文件太小，疑似不是视频');
  const put = putAsset(buf, 'video', 'mp4');
  const file = join(dataRoot(), put.src);
  const p = probe(file);
  return { name: put.src.split('/').pop()!, src: put.src, size: buf.length, durationSec: p.durationSec };
}

export function removeSpeaker(name: string): boolean {
  if (!/^[a-f0-9]{8,32}\.(mp4|mov|m4v)$/i.test(name)) throw new Error('文件名不合法');
  const file = join(SPEAKER_DIR(), name);
  if (!existsSync(file)) return false;
  unlinkSync(file);
  return true;
}
