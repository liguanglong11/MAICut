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

/** 下载上限：与上传一致（默认 512MB）。原来 `arrayBuffer()` 不设限，一个超大响应能把进程内存打爆。 */
function maxDownloadBytes(): number {
  const mb = Number(process.env.MAICUT_MAX_ASSET_MB ?? 512);
  return Math.max(1, Number.isFinite(mb) ? mb : 512) * 1024 * 1024;
}

async function readCapped(r: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(r.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new Error(`文件超过上限 ${Math.round(maxBytes / 1024 / 1024)}MB`);
  const chunks: Buffer[] = [];
  let total = 0;
  if (r.body) {
    for await (const c of r.body as any) {
      total += c.length;
      if (total > maxBytes) throw new Error(`文件超过上限 ${Math.round(maxBytes / 1024 / 1024)}MB`);
      chunks.push(Buffer.from(c));
    }
  }
  return Buffer.concat(chunks);
}

/**
 * SSRF 闸（2026-12-14 安全审计第 4 轮）：importSpeaker 的 URL 是用户给的，
 * 服务器会去 fetch —— 别让它去读云元数据（169.254.169.254 / metadata.google.internal 等）。
 * 设了 MAICUT_FETCH_ALLOW_HOSTS（逗号分隔）就只允许这些 host —— 对外暴露时建议设。
 * 默认不清 localhost（默认素材服务就在 127.0.0.1:8899）。
 */
const BLOCKED_METADATA_HOSTS = new Set(['169.254.169.254', '169.254.170.2', 'metadata.google.internal', 'metadata', 'instance-data', '100.100.100.200', 'fd00:ec2::254']);
export function assertSafeFetchUrl(raw: string, env: NodeJS.ProcessEnv = process.env): void {
  const u = new URL(raw);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('只允许 http(s) 链接');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (BLOCKED_METADATA_HOSTS.has(host) || /^169\.254\./.test(host) || /^fe80:/i.test(host)) {
    throw new Error(`拒绝访问内网元数据地址：${host}`);
  }
  const allow = String(env.MAICUT_FETCH_ALLOW_HOSTS ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes(host) && !allow.includes(u.host.toLowerCase())) {
    throw new Error(`不在 MAICUT_FETCH_ALLOW_HOSTS 白名单：${host}`);
  }
}

export async function importSpeaker(url: string): Promise<SpeakerAsset> {
  if (!/^https?:\/\/|^data:/.test(url) && !/^[\w.-]+\.(mp4|mov|m4v)$/i.test(url)) throw new Error('链接只能是 http(s):// 或 data:');
  const u = /^https?:|^data:/.test(url) ? url : `http://127.0.0.1:8899/assets/${url.replace(/\.mp4$/i, '')}.mp4`;
  if (/^https?:/i.test(u)) assertSafeFetchUrl(u);
  const r = await fetch(u);
  if (!r.ok) throw new Error(`下载失败：${r.status} ${u}`);
  const buf = await readCapped(r, maxDownloadBytes());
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
