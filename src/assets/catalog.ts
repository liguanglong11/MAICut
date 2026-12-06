/**
 * 素材目录（画面层）
 *
 * 数据源：素材服务（默认 http://127.0.0.1:8899）的云素材批次 manifest。
 * 这些是 1080×1920 竖屏、带 topics/description/scene/tone/motion 标签的片段，
 * 比本地那 194 条「探店切片」（带烧死字幕）更适合当 B-roll。
 */
import { existsSync } from 'node:fs';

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

const NAS_ROOT = process.env.MAICUT_NAS_BROLL_ROOT ?? '/host/longvideo';
const BATCHES = ['broll_cloud_batch01', 'broll_cloud_batch02', 'broll_cloud_batch03', 'broll_cloud_batch04', 'mx_cloud_batch05'];

export async function loadCatalog(baseUrl = 'http://127.0.0.1:8899'): Promise<Catalog> {
  const items: CatalogItem[] = [];
  const seen = new Set<string>();
  for (const b of BATCHES) {
    let j: any;
    try {
      const r = await fetch(`${baseUrl}/${b}/manifest.json`);
      if (!r.ok) continue;
      j = await r.json();
    } catch {
      continue;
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
      const localPath = `${NAS_ROOT}/${b}/${path}`;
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
