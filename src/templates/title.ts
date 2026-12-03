/**
 * 片头 / 片尾模板
 *
 * 复用 title 镜型（kicker + 大标题），插入到时间轴头或尾：
 *   - 片头：插到 0，所有内容整体右移
 *   - 片尾：追加到总时长之后
 *
 * 模板参数都进 document，后续可在分镜台里继续改卡文。
 */
import type { DocumentT } from '../schema/document.js';
import { insertItem, totalFrames } from '../timeline/edit.js';

export type TemplatePosition = 'head' | 'tail';

export type TemplateOptions = {
  title?: string;
  kicker?: string;
  durationSec?: number;
};

const DEFAULTS = {
  head: { kicker: 'MAICut', title: '标题' },
  tail: { kicker: '下期见', title: '谢谢观看' },
};

export function buildTemplate(position: TemplatePosition, opts: TemplateOptions = {}, fps = 30) {
  const d = DEFAULTS[position];
  return {
    id: position === 'head' ? 'head' : 'tail',
    type: 'composite',
    track: 't_video',
    from: 0,
    durationInFrames: Math.max(1, Math.round((opts.durationSec ?? 3) * fps)),
    kind: 'title',
    params: {
      kicker: opts.kicker ?? d.kicker,
      title: opts.title ?? d.title,
    },
    reason: position === 'head' ? 'template：片头' : 'template：片尾',
  };
}

/** 把模板插进文档，返回新文档与受影响 id */
export function addTemplate(doc: DocumentT, position: TemplatePosition, opts: TemplateOptions = {}): { doc: DocumentT; changed: string[] } {
  const fps = doc.project.fps;
  const item = buildTemplate(position, opts, fps);
  const at = position === 'head' ? 0 : totalFrames(doc);
  const r = insertItem(doc, item, at);
  return { doc: r.doc, changed: r.changed };
}
