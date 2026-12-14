/**
 * 素材目录（画面层）
 *
 * 数据源：素材服务（默认 http://127.0.0.1:8899）的云素材批次 manifest。
 * 这些是 1080×1920 竖屏、带 topics/description/scene/tone/motion 标签的片段，
 * 比本地那 194 条「探店切片」（带烧死字幕）更适合当 B-roll。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export type CatalogItem = {
  id: string;
  /** NAS 本地绝对路径（存在时优先于 URL） */
  localPath?: string;
  url: string;
  topics: string[];
  description: string;
  scene?: string;
  tone?: string;
  motion?: string;
  people?: boolean;
  durationSec: number;
  width: number;
  height: number;
  orientation: 'portrait' | 'landscape' | 'square';
  aiGeneratedLook?: boolean;
};

export type Catalog = { baseUrl: string; items: CatalogItem[]; generatedAt: string };

const ROOT = resolve(import.meta.dirname, '../..');
const BATCHES = ['broll_cloud_batch01', 'broll_cloud_batch02', 'broll_cloud_batch03', 'broll_cloud_batch04', 'mx_cloud_batch05'];

/** 本地素材根：MAICUT_NAS_BROLL_ROOT → /host/longvideo（NAS）→ 仓库内 materials/（Mac 本地素材库）。 */
export function materialsRoot(): string {
  return process.env.MAICUT_NAS_BROLL_ROOT ?? (existsSync('/host/longvideo') ? '/host/longvideo' : join(ROOT, 'materials'));
}

export async function loadCatalog(baseUrl = 'http://127.0.0.1:8899'): Promise<Catalog> {
  const items: CatalogItem[] = [];
  const seen = new Set<string>();
  const root = materialsRoot();
  for (const b of BATCHES) {
    let j: any;
    try {
      const r = await fetch(`${baseUrl}/${b}/manifest.json`);
      if (r.ok) j = await r.json();
    } catch {
      /* 素材服务没开 → 下面看本地清单 */
    }
    if (!j) {
      // 离线回退：8899 不在（Mac 迁机后/素材服务没起）时读本地 materials/<batch>/manifest.json
      try { j = JSON.parse(readFileSync(join(root, b, 'manifest.json'), 'utf8')); } catch { continue; }
    }
    for (const it of j.items ?? []) {
      const w = Number(it.width ?? 0);
      const h = Number(it.height ?? 0);
      const rawPath = String(it.path ?? `video/${it.filename}`);
      // manifest 里的 path 可能已带批次前缀，避免拼成 broll_cloud_batch01/broll_cloud_batch01/...
      const path = rawPath.startsWith(`${b}/`) ? rawPath.slice(b.length + 1) : rawPath;
      let id = String(it.id ?? it.filename ?? `${b}-${items.length}`);
      if (seen.has(id)) id = `${id}__${b}`;
      seen.add(id);
      const localPath = join(root, b, path);
      items.push({
        id,
        ...(existsSync(localPath) ? { localPath } : {}),
        url: `${baseUrl}/${b}/${path}`,
        topics: Array.isArray(it.topics) ? it.topics.map(String) : [],
        description: String(it.description ?? ''),
        scene: it.scene,
        tone: it.tone,
        motion: it.motion,
        people: !!it.people,
        durationSec: Number(it.duration ?? 0),
        width: w,
        height: h,
        orientation: h > w ? 'portrait' : w > h ? 'landscape' : 'square',
        aiGeneratedLook: !!it.ai_generated_look,
      });
    }
  }
  return { baseUrl, items, generatedAt: new Date().toISOString() };
}
