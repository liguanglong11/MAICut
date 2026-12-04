/**
 * 音频混音计划（含交叉淡变）
 *
 * 同轨相邻两段若重叠（交叉转场留下的重叠），
 * 前段在重叠区淡出、后段淡入，避免两句话同时响。
 */
export type MixItem = { id: string; track: string; from: number; durationInFrames: number; src: string; volume?: number; trimInSec?: number };
export type MixPlan = { id: string; src: string; startSec: number; durSec: number; trimInSec: number; fadeInSec: number; fadeOutSec: number; volume?: number };

export function planAudioMix(items: MixItem[], fps: number, minFadeSec = 0.05): MixPlan[] {
  const byTrack = new Map<string, MixItem[]>();
  for (const it of items) {
    const arr = byTrack.get(it.track) ?? [];
    arr.push(it);
    byTrack.set(it.track, arr);
  }

  const plan: MixPlan[] = [];
  for (const arr of byTrack.values()) {
    arr.sort((a, b) => a.from - b.from);
    arr.forEach((it, i) => {
      const prev = arr[i - 1];
      const next = arr[i + 1];
      const overlapIn = prev ? Math.max(0, prev.from + prev.durationInFrames - it.from) : 0;
      const overlapOut = next ? Math.max(0, it.from + it.durationInFrames - next.from) : 0;
      const fadeIn = overlapIn / fps;
      const fadeOut = overlapOut / fps;
      plan.push({
        id: it.id,
        src: it.src,
        startSec: it.from / fps,
        durSec: it.durationInFrames / fps,
        trimInSec: Math.max(0, it.trimInSec ?? 0),
        fadeInSec: fadeIn >= minFadeSec ? fadeIn : 0,
        fadeOutSec: fadeOut >= minFadeSec ? fadeOut : 0,
        volume: it.volume,
      });
    });
  }
  return plan;
}

/**
 * 单条音频的 ffmpeg filter 串（混音器与测试共用）。
 * 关键：**永远 atrim 到 [trimIn, trimIn+dur)**；否则整段原声在 trimIn=0 时会越过本句继续播。
 */
export function audioFilter(m: MixPlan): string {
  const parts: string[] = [
    `atrim=start=${m.trimInSec.toFixed(3)}:end=${(m.trimInSec + m.durSec).toFixed(3)}`,
    'asetpts=PTS-STARTPTS',
  ];
  if (m.fadeInSec > 0) parts.push(`afade=t=in:st=0:d=${m.fadeInSec.toFixed(3)}`);
  if (m.fadeOutSec > 0) parts.push(`afade=t=out:st=${Math.max(0, m.durSec - m.fadeOutSec).toFixed(3)}:d=${m.fadeOutSec.toFixed(3)}`);
  const ms = Math.round(m.startSec * 1000);
  parts.push(`adelay=${ms}|${ms}`);
  if (m.volume != null && m.volume !== 1) parts.push(`volume=${m.volume}`);
  return parts.join(',');
}
