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
  for (const clause of clauses.length ? clauses : [text]) {
    if ([...clause].length <= maxChars) pieces.push(clause);
    else {
      for (const part of clause.split(CONNECTORS).map(cleanCaptionText).filter(Boolean)) pieces.push(part);
    }
  }
  const out: string[] = [];
  let cur = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  for (const piece of pieces) {
    if ([...piece].length > maxChars) {
      flush();
      const chars = [...piece];
      for (let i = 0; i < chars.length; i += maxChars) out.push(chars.slice(i, i + maxChars).join(''));
      continue;
    }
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
      const chunks = splitCaptionText(c.text, maxChars);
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
