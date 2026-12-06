import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { renderItem, Caption } from './renderItem';
import { ShotTransition } from './transitions';
import { resolveLook, filterCss, maskStyle } from './look';

/**
 * 单镜片段（P2 增量渲染的基本单位）
 *
 * 只渲染「这一镜」：背景 + 卡/大字 + 字幕，时间从 0 起（局部时间）。
 * 不包含：全局 HUD、进度条、音频（音频在拼装期混）。
 * 这样片段的像素不依赖它在全片的位置 → 可缓存、可复用。
 */
export type ShotClipProps = { doc: any; shotId: string };

export const ShotClip: React.FC<ShotClipProps> = ({ doc, shotId }) => {
  const items: any[] = doc?.items ?? [];
  const shot = items.find((i) => i.id === shotId);
  if (!shot) return <AbsoluteFill style={{ backgroundColor: '#000' }} />;

  const from = shot.from;
  const bg = items.find((i) => i.track === 't_bg' && i.from === from && i.src);
  const cap = items.find((i) => i.type === 'caption' && i.from === from);
  const S = Math.min(doc?.project?.width ?? 1080, doc?.project?.height ?? 1920);
  const subCfg = cap?.cues?.length ? { cues: cap.cues, size: Math.round(Number(cap.cues[0]?.style?.sizePct ?? 0.06) * S), bottomNorm: 0.14, maxLines: 2, wrap: true } : undefined;
  const contentStyle = {
    filter: filterCss(resolveLook(doc, shot)),
    ...maskStyle(shot.mask),
  } as React.CSSProperties;

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <ShotTransition item={shot}>
      <AbsoluteFill style={contentStyle}>
        {bg ? (
          <Img
            src={staticFile(bg.src)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : null}
        {renderItem(shot, doc?.project?.accent, { subCfg, hud: doc?.project?.hud, hasBg: !!bg })}
      </AbsoluteFill>
      {cap ? <Caption cues={cap.cues ?? []} accent={doc?.project?.accent} bilingual={cap.bilingual !== false} style={cap.style} karaoke={cap.karaoke === true} inAnim={cap.inAnim} outAnim={cap.outAnim} /> : null}
      </ShotTransition>
    </AbsoluteFill>
  );
};

/** 片段时长（帧） */
export function shotFrames(doc: any, shotId: string): number {
  const shot = (doc?.items ?? []).find((i: any) => i.id === shotId);
  return Math.max(1, shot?.durationInFrames ?? 30);
}
