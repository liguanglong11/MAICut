/**
 * 片段指纹（P2 增量渲染的缓存键）
 *
 * 规则：
 *   - 排除 id / from（挪位置不改变像素，不该失效）
 *   - 包含 durationInFrames（片段长度变了，文件必须重建）
 *   - 包含引用到的素材（bg/caption 的 asset 与 src）
 *   - 包含 RENDERER_VERSION（渲染器改了要全量失效）
 */
import { createHash } from 'node:crypto';
import type { DocumentT } from '../schema/document.js';

/** 渲染器代码改动时手动 +1，触发全量重渲 */
export const RENDERER_VERSION = 'r2026-12-03.4';

const strip = (o: any) => {
  if (!o) return null;
  const { id: _id, from: _from, ...rest } = o;
  return rest;
};

export function shotFingerprint(doc: DocumentT, shotId: string): string {
  const items = (doc.items as any[]) ?? [];
  const shot = items.find((i) => i.id === shotId);
  if (!shot) throw new Error(`找不到镜头 ${shotId}`);

  const bg = items.find((i) => i.track === 't_bg' && i.from === shot.from && i.src);
  const cap = items.find((i) => i.type === 'caption' && i.from === shot.from);

  const assetOf = (id?: string) => (id ? (doc.assets as any)[id] ?? null : null);

  const payload = {
    v: RENDERER_VERSION,
    project: { width: doc.project.width, height: doc.project.height, fps: doc.project.fps, aspect: doc.project.aspect },
    shot: strip(shot),
    bg: bg ? { type: bg.type, src: bg.src, fit: bg.fit, asset: assetOf(bg.assetId) } : null,
    cap: cap ? strip(cap) : null,
    shotAsset: assetOf(shot.assetId),
  };

  return createHash('sha1').update(JSON.stringify(payload)).digest('hex').slice(0, 20);
}
