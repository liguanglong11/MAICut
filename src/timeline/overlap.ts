/**
 * 真·交叉转场的重叠布局
 *
 * 规则：镜头 i 若有 transitionIn，则它的起点 = 上一镜结束 - d（重叠 d）。
 * 属于该镜的「整束」元素（同 from 的字幕/背景/配音、切点附近的音效）一起前移，
 * BGM 这类跨全片音频不动。重叠只发生在视频上：
 *   - 视频按重叠量裁掉首尾（见 render-incremental 的 frameRange）
 *   - 配音会自然重叠 d 秒（相当于音频交叉）
 *
 * 注意：这会改变总时长（每个转场少 d 帧），调用方需要重新渲染。
 */
import type { DocumentT } from '../schema/document.js';

export function relayoutByTransitions(doc: DocumentT): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps;
  const shots = (d.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const changed: string[] = [];
  let prevEnd = 0;

  shots.forEach((shot, i) => {
    const overlap = i === 0 ? 0 : Math.round((shot.transitionIn?.dur ?? 0) * fps);
    const newFrom = i === 0 ? 0 : Math.max(0, prevEnd - overlap);
    // 上一镜的字幕/背景在重叠区让位，避免同轨重叠
    if (overlap > 0 && i > 0) {
      const prev = shots[i - 1] as any;
      for (const it of d.items as any[]) {
        if (it.track !== 't_sub' && it.track !== 't_bg') continue;
        if (it.from === prev.from) {
          it.durationInFrames = Math.max(1, it.durationInFrames - overlap);
          changed.push(it.id);
        }
      }
    }

    const delta = newFrom - shot.from;
    if (delta !== 0) {
      const oldFrom = shot.from;
      shot.from = newFrom;
      changed.push(shot.id);
      // 整束：同原 from 的字幕/背景/配音
      for (const it of d.items as any[]) {
        if (it.id === shot.id) continue;
        if (it.track === 't_music' || it.type === 'composite') continue;
        if (it.from === oldFrom) {
          it.from = Math.max(0, it.from + delta);
          changed.push(it.id);
        }
      }
      // 切点音效：原切点 ±1s 内的 t_sfx 跟着移
      for (const it of d.items as any[]) {
        if (it.id === shot.id || it.track !== 't_sfx') continue;
        if (Math.abs(it.from - (oldFrom - Math.round(0.15 * fps))) <= fps) {
          it.from = Math.max(0, it.from + delta);
          changed.push(it.id);
        }
      }
    }
    prevEnd = shot.from + shot.durationInFrames;
  });

  return { doc: d as DocumentT, changed };
}

/** 每个镜头实际要渲染的帧区间（裁掉与邻居重叠的部分） */
export function renderRanges(doc: DocumentT): Array<{ id: string; start: number; end: number; frames: number }> {
  const fps = doc.project.fps;
  const shots = (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  return shots.map((s, i) => {
    const next = shots[i + 1];
    const start = s.transitionIn ? Math.round(Number(s.transitionIn.dur ?? 0) * fps) : 0;
    const endTrim = next?.transitionIn ? Math.round(Number(next.transitionIn.dur ?? 0) * fps) : 0;
    const end = Math.max(start + 1, s.durationInFrames - 1 - endTrim);
    return { id: s.id, start, end, frames: end - start + 1 };
  });
}
