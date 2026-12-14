/**
 * 配乐（BGM）
 *
 * 素材来自素材服务的 music 清单（253 首，Coverr）。
 * 应用时下载到内容寻址库 assets/bgm/，再按时间轴循环铺满全片。
 * 音量默认 0.12（垫在配音下面），首尾有淡入淡出。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DocumentT } from '../schema/document.js';
import { putAsset } from '../assets/store.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFPROBE = existsSync(join(ROOT, 'bin/ffprobe')) ? join(ROOT, 'bin/ffprobe') : 'ffprobe';
const CATALOG = join(ROOT, 'build/music.json');
const MANIFEST = 'http://127.0.0.1:8899/assets_manifest_20261110.json';
const BASE = 'http://127.0.0.1:8899';

export type BgmTrack = { id: string; title: string; url: string; durationSec: number; mood?: string; genre?: string };

export async function getMusicCatalog(): Promise<BgmTrack[]> {
  if (existsSync(CATALOG)) {
    try {
      return JSON.parse(readFileSync(CATALOG, 'utf8')) as BgmTrack[];
    } catch {
      /* 重新生成 */
    }
  }
  const r = await fetch(MANIFEST);
  if (!r.ok) throw new Error(`拉取素材清单失败：${r.status}`);
  const j: any = await r.json();
  const tracks: BgmTrack[] = (j.assets ?? [])
    .filter((x: any) => x.type === 'music' && x.remote_file)
    .map((x: any) => ({
      id: String(x.id),
      title: String(x.title ?? x.id),
      url: `${BASE}/${x.remote_file}`,
      durationSec: Number(x.dur ?? 0),
      mood: (x.moods_cn ?? [])[0],
      genre: (x.genres_cn ?? [])[0],
    }));
  writeFileSync(CATALOG, JSON.stringify(tracks));
  return tracks;
}

/** 本地配乐库：MAICUT_MUSIC_DIR → 仓库内 materials/music（Mac 迁机后 8899 不在时的回退） */
export function musicDir(): string | null {
  const d = process.env.MAICUT_MUSIC_DIR ?? join(ROOT, 'materials/music');
  return existsSync(d) ? d : null;
}

/** 下载（或读本地库）并写入内容寻址库，返回可用的 src 与真实时长 */
export async function ensureBgmFile(track: BgmTrack): Promise<{ src: string; durationSec: number }> {
  let buf: Buffer | null = null;
  const dir = musicDir();
  const fileName = decodeURIComponent(String(track.url).split('/').pop() || '');
  if (dir && fileName) {
    const local = join(dir, fileName);
    if (existsSync(local)) buf = readFileSync(local);
  }
  if (!buf) {
    try {
      const r = await fetch(track.url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e: any) {
      throw new Error(`配乐文件取不到：${track.url}（本地库 ${dir ?? '无'} 没有 ${fileName || '?'}；素材服务 8899 也可能没开）`.slice(0, 200));
    }
    if (!buf.length) throw new Error(`配乐文件为空：${track.url}`);
  }
  const put = putAsset(buf, 'bgm', 'mp3');
  let dur = track.durationSec;
  try {
    dur = Number(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', put.file], { encoding: 'utf8' }).trim());
  } catch {
    /* 用清单时长 */
  }
  return { src: put.src, durationSec: dur || track.durationSec || 30 };
}

export type BgmOptions = { volume?: number; fadeInSec?: number; fadeOutSec?: number };

/** 按总时长循环铺满；每次应用会先清掉旧的 t_music */
export function addBgm(doc: DocumentT, track: { id: string; src: string; durationSec: number }, opts: BgmOptions = {}): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps;
  const total = (d.items as any[]).reduce((a: number, it: any) => Math.max(a, it.from + it.durationInFrames), 0);
  const trackFrames = Math.max(1, Math.round(track.durationSec * fps));
  const volume = opts.volume ?? 0.12;
  const fadeIn = opts.fadeInSec ?? 0.8;
  const fadeOut = opts.fadeOutSec ?? 1.2;

  const assetId = `bgm_${track.id}`;
  if (!d.assets[assetId]) {
    d.assets[assetId] = {
      id: assetId,
      hash: Buffer.from(track.src).toString('hex').slice(0, 16).padEnd(16, '0'),
      type: 'audio',
      durationSec: track.durationSec,
      url: track.src,
      provenance: { source: 'library', aiGenerated: false },
    };
  }
  if (!d.tracks.find((t: any) => t.id === 't_music')) d.tracks.push({ id: 't_music', type: 'audio', z: 0 });

  // 清掉旧 BGM
  d.items = (d.items as any[]).filter((i) => i.track !== 't_music');

  const changed: string[] = [];
  let from = 0;
  let i = 0;
  while (from < total) {
    const dur = Math.min(trackFrames, total - from);
    const id = `bgm_${i + 1}`;
    d.items.push({
      id,
      type: 'audio',
      track: 't_music',
      from,
      durationInFrames: dur,
      assetId,
      src: track.src,
      volume,
      fadeInSec: from === 0 ? fadeIn : 0,
      fadeOutSec: from + dur >= total ? fadeOut : 0,
    });
    changed.push(id);
    from += dur;
    i += 1;
  }

  return { doc: d as DocumentT, changed };
}
