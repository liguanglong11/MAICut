/**
 * 字幕相关：SRT 导出 + 无字版（剥离 caption 层）
 */
import type { DocumentT } from '../schema/document.js';

function ms(n: number): string {
  const total = Math.max(0, Math.round(n));
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const x = total % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(x).padStart(3, '0')}`;
}

export type SrtLang = 'zh' | 'en' | 'both';

export function toSrt(doc: DocumentT, opts: { lang?: SrtLang } = {}): string {
  const lang = opts.lang ?? 'zh';
  const fps = doc.project.fps;
  const items = (doc.items as any[]).filter((i) => i.type === 'caption').sort((a, b) => a.from - b.from);
  const end = (doc.items as any[]).reduce((a, i) => Math.max(a, i.from + i.durationInFrames), 0);
  const lines: string[] = [];
  let idx = 1;
  for (const it of items) {
    for (const cue of it.cues ?? []) {
      const start = Math.max(0, (it.from + cue.from * fps) / fps) * 1000;
      const stop = Math.min(end, it.from + cue.to * fps) / fps * 1000;
      if (stop <= start) continue;
      const zh = String(cue.text ?? '');
      const en = String(cue.textEn ?? '');
      const text = lang === 'en' ? (en || zh) : lang === 'both' ? [zh, en].filter(Boolean).join('\n') : zh;
      lines.push(String(idx++), `${ms(start)} --> ${ms(stop)}`, text, '');
    }
  }
  return lines.join('\n');
}

/** 无字版：去掉 caption 层（不动时间轴） */
export function stripCaptions(doc: DocumentT): DocumentT {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  d.items = (d.items ?? []).filter((i: any) => i.type !== 'caption');
  return d as DocumentT;
}
