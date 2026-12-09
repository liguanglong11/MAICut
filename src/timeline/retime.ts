/** 文档帧率重定时：只改帧数，不改秒级内容/音频/字幕 cue。 */
import type { DocumentT } from '../schema/document.js';

export function retimeFps(doc: DocumentT, newFps: number): DocumentT {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const oldFps = Number(d.project?.fps ?? 30);
  if (!(newFps > 0) || Math.abs(newFps - oldFps) < 1e-6) return d as DocumentT;
  const f = newFps / oldFps;
  d.project.fps = newFps;
  for (const it of d.items ?? []) {
    it.from = Math.round(Number(it.from) * f);
    it.durationInFrames = Math.max(1, Math.round(Number(it.durationInFrames) * f));
    // 秒级字段保持不变：cue.from/to、params.sourceInSec/startFromSec、trimIn、transitionIn.dur
  }
  return d as DocumentT;
}
