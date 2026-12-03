/**
 * 拖动吸附：把帧号吸到最近的切点（镜头起点/终点）
 */
export function snapFrame(frame: number, targets: number[], tolerance: number): { frame: number; snapped: boolean; target?: number } {
  if (!targets.length || tolerance <= 0) return { frame, snapped: false };
  let best: number | null = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const d = Math.abs(t - frame);
    if (d < bestDist) { bestDist = d; best = t; }
  }
  if (best != null && bestDist <= tolerance) return { frame: best, snapped: true, target: best };
  return { frame, snapped: false };
}

/** 所有镜头边界（毫秒帧） */
export function shotBoundaries(shots: Array<{ from: number; durationInFrames: number }>): number[] {
  const out = new Set<number>();
  for (const s of shots) {
    out.add(s.from);
    out.add(s.from + s.durationInFrames);
  }
  return [...out].sort((a, b) => a - b);
}
