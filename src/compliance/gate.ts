/**
 * 合规闸门（P5「只报改拦」的第一步）
 *
 * 扫描 document 里所有「会出现在画面上」的文字：
 *   - caption 的 cue.text
 *   - composite 的卡文（title / lines[].text / sub）
 *
 * 用途：
 *   - 生成时（planDocument）返回体检结果
 *   - 渲染前（POST /api/render）拦下 block 级，除非显式 force
 */
import type { DocumentT } from '../schema/document.js';
import { scanBanned, type Hit } from './banned.js';

export type DocHit = Hit & { itemId: string; where: 'caption' | 'card'; text: string };

export type GateResult = {
  blocked: boolean;
  warned: boolean;
  blockCount: number;
  warnCount: number;
  hits: DocHit[];
};

/** 取出所有上屏文字 */
export function textsOnScreen(doc: DocumentT): Array<{ itemId: string; where: 'caption' | 'card'; text: string }> {
  const out: Array<{ itemId: string; where: 'caption' | 'card'; text: string }> = [];
  for (const it of doc.items as any[]) {
    if (it.type === 'caption') {
      for (const c of it.cues ?? []) out.push({ itemId: it.id, where: 'caption', text: String(c.text ?? '') });
    } else if (it.type === 'composite') {
      const p = it.params ?? {};
      if (p.title) out.push({ itemId: it.id, where: 'card', text: String(p.title) });
      for (const l of p.lines ?? []) if (l?.text) out.push({ itemId: it.id, where: 'card', text: String(l.text) });
      if (p.sub) out.push({ itemId: it.id, where: 'card', text: String(p.sub) });
    }
  }
  return out;
}

export function checkDocument(doc: DocumentT): GateResult {
  const hits: DocHit[] = [];
  for (const t of textsOnScreen(doc)) {
    const r = scanBanned(t.text);
    for (const h of r.hits) hits.push({ ...h, itemId: t.itemId, where: t.where, text: t.text });
  }
  const blockCount = hits.filter((h) => h.severity === 'block').length;
  const warnCount = hits.filter((h) => h.severity === 'warn').length;
  return { blocked: blockCount > 0, warned: warnCount > 0, blockCount, warnCount, hits };
}

/** 给人看的逐条摘要 */
export function formatGate(g: GateResult): string[] {
  if (!g.hits.length) return ['合规检查：无命中'];
  const cat: Record<string, string> = { adlaw: '广告法', industry: '行业', platform: '平台' };
  return g.hits.map((h) => `${h.severity === 'block' ? '拦' : '警'} [${cat[h.category] ?? h.category}] ${h.word}（${h.itemId}·${h.where}）${h.suggest ? ` → ${h.suggest}` : ''}`);
}
