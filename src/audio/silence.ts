/** 气口/静音检测：silencedetect 日志 → 秒区间。 */
export type SilenceRange = { start: number; end: number; duration: number };

export function parseSilenceLog(log: string): SilenceRange[] {
  const out: SilenceRange[] = [];
  let start: number | null = null;
  for (const line of String(log ?? '').split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*(-?\d+(?:\.\d+)?)/);
    if (s) { start = Number(s[1]); continue; }
    const e = line.match(/silence_end:\s*(-?\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(-?\d+(?:\.\d+)?)/);
    if (e && start != null) {
      const end = Number(e[1]);
      const duration = Number(e[2]);
      if (end > start && duration > 0) out.push({ start: +start.toFixed(3), end: +end.toFixed(3), duration: +duration.toFixed(3) });
      start = null;
    }
  }
  return out;
}

export function summarizeSilence(ranges: SilenceRange[]): { count: number; total: number; longest: number } {
  return { count: ranges.length, total: +ranges.reduce((a, r) => a + r.duration, 0).toFixed(3), longest: +Math.max(0, ...ranges.map((r) => r.duration)).toFixed(3) };
}
