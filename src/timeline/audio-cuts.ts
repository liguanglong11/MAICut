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
