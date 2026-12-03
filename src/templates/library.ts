/**
 * 片头/片尾模板库
 *
 * 模板 = 预设的 title 镜型（kicker + title + variant + 时长）。
 * 应用后就是普通 composite item，仍可在分镜台改标题/换版式。
 */
import type { DocumentT } from '../schema/document.js';
import { insertItem, totalFrames } from '../timeline/edit.js';
import { assetsDir } from '../assets/store.js';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export type TemplatePosition = 'head' | 'tail';
export type TitleVariant = 'bar' | 'center' | 'minimal';

export type TemplateDef = {
  id: string;
  position: TemplatePosition;
  label: string;
  kind: 'title';
  variant: TitleVariant;
  kicker: string;
  title: string;
  durationSec: number;
  /** 'auto' = 应用时取素材库第一张静帧 */
  bg?: 'auto';
};

/** 取素材库第一张静帧作为模板背景（没有就返回 undefined，模板自动降级为纯文字） */
export function pickTemplateBg(): string | undefined {
  try {
    const dir = join(assetsDir(), 'still');
    const f = readdirSync(dir).find((x) => x.endsWith('.jpg'));
    return f ? `assets/still/${f}` : undefined;
  } catch {
    return undefined;
  }
}

export const TEMPLATES: TemplateDef[] = [
  { id: 'head-bar', position: 'head', label: '片头 · 竖条标题', kind: 'title', variant: 'bar', kicker: 'MAICut', title: '标题', durationSec: 3 },
  { id: 'head-center', position: 'head', label: '片头 · 居中大字', kind: 'title', variant: 'center', kicker: 'MAICut', title: '标题', durationSec: 3 },
  { id: 'head-minimal', position: 'head', label: '片头 · 极简', kind: 'title', variant: 'minimal', kicker: 'MAICUT', title: '标题', durationSec: 3 },
  { id: 'tail-thanks', position: 'tail', label: '片尾 · 谢谢观看', kind: 'title', variant: 'bar', kicker: '下期见', title: '谢谢观看', durationSec: 3 },
  { id: 'tail-center', position: 'tail', label: '片尾 · 居中收尾', kind: 'title', variant: 'center', kicker: 'THE END', title: '下期见', durationSec: 3 },
  { id: 'tail-minimal', position: 'tail', label: '片尾 · 极简留白', kind: 'title', variant: 'minimal', kicker: 'MAICUT', title: '谢谢观看', durationSec: 3 },
  { id: 'head-cover', position: 'head', label: '片头 · 封面遮罩', kind: 'title', variant: 'center', kicker: 'MAICut', title: '标题', durationSec: 3, bg: 'auto' },
  { id: 'tail-cover', position: 'tail', label: '片尾 · 封面遮罩', kind: 'title', variant: 'center', kicker: 'THE END', title: '谢谢观看', durationSec: 3, bg: 'auto' },
];

export function getTemplate(id: string): TemplateDef | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function buildFromTemplate(tpl: TemplateDef, title?: string, fps = 30, bgSrc?: string) {
  const bg = tpl.bg ? bgSrc ?? pickTemplateBg() : undefined;
  return {
    id: tpl.position === 'head' ? 'head' : 'tail',
    type: 'composite',
    track: 't_video',
    from: 0,
    durationInFrames: Math.max(1, Math.round(tpl.durationSec * fps)),
    kind: tpl.kind,
    params: { kicker: tpl.kicker, title: title ?? tpl.title, variant: tpl.variant, ...(bg ? { bg } : {}) },
    reason: `template：${tpl.label}`,
  };
}

export function applyTemplate(doc: DocumentT, templateId: string, title?: string): { doc: DocumentT; changed: string[] } {
  const tpl = getTemplate(templateId);
  if (!tpl) throw new Error(`模板不存在：${templateId}`);
  const item = buildFromTemplate(tpl, title, doc.project.fps);
  const at = tpl.position === 'head' ? 0 : totalFrames(doc);
  return insertItem(doc, item, at);
}
