/**
 * J-cut：下一句旁白提前进入（声音先于画面）
 *
 * 只动 t_voice 音频的起点，不动画面/字幕/时间轴长度。
 * 音频轨允许重叠（见 schema），所以可以压到上一镜里。
 *
 * L-cut 说明：L-cut 需要「上一句的声音在下一镜画面里继续」，而我们的旁白是
 * 逐句 TTS，句子说完即结束，没有可延续的音频尾巴；已有的交叉转场（视频重叠
 * d 秒、旁白按绝对时间播放）实际上已经产生了 L-cut 的听感，因此不再单独做。
 */
import type { DocumentT } from '../schema/document.js';

export function applyJCut(doc: DocumentT, jcutSec = 0.3): { doc: DocumentT; changed: string[] } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps;
  const j = Math.max(0, Math.round(Number(jcutSec) * fps));
  if (!j) return { doc: d, changed: [] };
  const shots = (d.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const changed: string[] = [];

  shots.forEach((shot, idx) => {
    if (idx === 0) return;
    for (const it of d.items as any[]) {
      if (it.track !== 't_voice' || it.type !== 'audio') continue;
      if (it.from !== shot.from) continue; // 只认「这句的起点 = 该镜起点」的旁白
      it.from = Math.max(0, it.from - j);
      changed.push(it.id);
    }
  });

  return { doc: d as DocumentT, changed };
}

/**
 * L-cut：画面先切、声音后走（与 J-cut 对称的音频重排）。
 *
 * 逐句音频没有真实尾巴时，能做到的是「下一句声音延后 d」；有连续原声（口播导入的
 * 整段 wav）时，前一句同时延长 d，形成声音跨过切点。最后一句不再后移，避免音轨
 * 超出片尾被截断。只改 t_voice，不动画面/字幕/时间轴长度。
 */
export function applyLCut(doc: DocumentT, lcutSec = 0.3): { doc: DocumentT; changed: string[]; count: number } {
  const d = JSON.parse(JSON.stringify(doc)) as any;
  const fps = d.project.fps;
  const delta = Math.max(0, Math.round(Number(lcutSec) * fps));
  if (!delta) return { doc: d as DocumentT, changed: [], count: 0 };
  const shots = (d.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);
  const voiceOf = (shot: any) => (d.items as any[]).find((i: any) => i.type === 'audio' && i.track === 't_voice' && i.from === shot.from);
  const voices = shots.map(voiceOf);
  // deltas[i] = 第 i 个切点（shots[i-1]→shots[i]）的延后帧数
  const deltas: number[] = new Array(shots.length).fill(0);
  for (let i = 1; i < shots.length; i++) {
    const prev = voices[i - 1];
    const next = voices[i];
    if (!prev || !next) continue;
    const assetDur = Number(d.assets?.[prev.assetId]?.durationSec);
    const trim = Number(prev.trimIn ?? 0);
    const prevDur = prev.durationInFrames / fps;
    // 原声文件在句尾之后还有多少可用音频；TTS 句级文件通常为 0 → 不硬造
    const available = Number.isFinite(assetDur) ? Math.max(0, Math.floor((assetDur - trim - prevDur) * fps)) : delta;
    deltas[i] = Math.max(0, Math.min(delta, available, next.durationInFrames - 1));
  }

  const changed: string[] = [];
  let count = 0;
  for (let j = 0; j < shots.length; j++) {
    const v = voices[j];
    if (!v) continue;
    // 最后一句不前移，避免超出片尾；其余后移 deltas[j] 帧
    const shiftIn = j > 0 && j < shots.length - 1 ? deltas[j] : 0;
    const extendOut = j < shots.length - 1 ? deltas[j + 1] : 0;
    if (!shiftIn && !extendOut) continue;
    v.from = Math.max(0, v.from + shiftIn);
    v.durationInFrames = Math.max(1, v.durationInFrames + extendOut - shiftIn);
    v.trimIn = +((Number(v.trimIn ?? 0) + shiftIn / fps)).toFixed(3);
    changed.push(v.id);
    if (extendOut > 0) count += 1;
  }
  return { doc: d as DocumentT, changed, count };
}
