import { stripFillerChars } from '../text/fillers.js';
/** 字幕单行化：去标点，按语义/长度切 cue；不改 caption 时间轴。 */
const PUNCT = /[，。！？；：、,.!?;:]/g;
const CONNECTORS = /(?=(?:但是|所以|然后|因为|如果|而且|不过|其实|就是|我们|你们|可以|需要|这个|那个|还有|首先|其次|最后))/g;

export function cleanCaptionText(text: string): string {
  return String(text ?? '').replace(PUNCT, '').replace(/\s+/g, '').trim();
}

export function splitCaptionText(raw: string, maxChars = 12): string[] {
  const text = cleanCaptionText(raw);
  if (!text) return [];
  const clauses = String(raw ?? '')
    .split(/[，。！？；：、,.!?;:]+/)
    .map(cleanCaptionText)
    .filter(Boolean);
  const pieces: string[] = [];
  const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
  const wordsOf = (s: string): string[] => {
    const raw = [...segmenter.segment(s)].filter((x) => x.isWordLike).map((x) => x.segment);
    const out: string[] = [];
    const suffix = /(器|园|者|区|群|中心|平台|空间|基地|体系|系统|行业|市场|流量|配套|模式|项目|团队)$/;
    for (const w of raw) {
      const prev = out[out.length - 1];
      if (prev && [...prev].length >= 2 && suffix.test(w) && !/(的|了|着|过|和|与|及|在|是)$/.test(prev)) out[out.length - 1] = prev + w;
      else out.push(w);
    }
    return out;
  };
  for (const clause of clauses.length ? clauses : [text]) {
    if ([...clause].length <= maxChars) pieces.push(clause);
    else pieces.push(...wordsOf(clause));
  }
  const out: string[] = [];
  let cur = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  for (const piece of pieces) {
    // 单个词长于上限时整词保留，绝不把词拆成两行
    if ([...piece].length > maxChars) { flush(); out.push(piece); continue; }
    if ([...cur].length + [...piece].length <= maxChars) cur += piece;
    else { flush(); cur = piece; }
  }
  flush();
  // 避免 1 个字单独成行
  for (let i = out.length - 1; i > 0; i--) {
    if ([...out[i]].length < 2 && [...out[i - 1]].length + [...out[i]].length <= maxChars) {
      out[i - 1] += out[i]; out.splice(i, 1);
    }
  }
  return out.length ? out : [text.slice(0, maxChars)];
}

export function normalizeCaptionDoc(doc: any, maxChars = 12): { doc: any; changed: number; cues: number } {
  const d = JSON.parse(JSON.stringify(doc));
  let changed = 0, cues = 0;
  for (const it of d.items ?? []) {
    if (it.type !== 'caption' || !Array.isArray(it.cues)) continue;
    const next: any[] = [];
    for (const c of it.cues) {
      const cleaned = stripFillerChars(String(c.text ?? '')).text;
      if (!cleaned) continue;
      const chunks = splitCaptionText(cleaned, maxChars);
      if (!chunks.length) continue;
      const total = Math.max(0.01, Number(c.to) - Number(c.from));
      const textAll = chunks.join('');
      let cur = Number(c.from);
      chunks.forEach((text, i) => {
        const dur = i === chunks.length - 1 ? Number(c.to) - cur : (total * [...text].length) / Math.max(1, [...textAll].length);
        const out: any = { ...c, text, from: +cur.toFixed(3), to: +(cur + dur).toFixed(3) };
        if (i > 0) { delete out.words; delete out.highlights; out.textEn = ''; out.bilingual = false; }
        next.push(out);
        cur += dur;
      });
      changed++; cues += chunks.length;
    }
    it.cues = next;
  }
  return { doc: d, changed, cues };
}
