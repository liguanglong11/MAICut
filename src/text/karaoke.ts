/**
 * 卡拉 OK：逐字跟读着色（按句内时间均分每个字）
 *
 * 真正的逐词时间戳来自 ASR；TTS 目前只有整句时长，所以这里按字数均分。
 */
import type { DocumentT } from '../schema/document.js';

export function setKaraoke(doc: DocumentT, on: boolean): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const changed: string[] = [];
  for (const it of d.items as any[]) {
    if (it.type !== 'caption') continue;
    it.karaoke = !!on;
    changed.push(it.id);
  }
  return { doc: d as DocumentT, changed };
}
