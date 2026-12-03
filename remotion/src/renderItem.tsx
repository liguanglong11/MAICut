import React from 'react';
import { cardFontSize } from '../../src/render/layout';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * 按 kind 渲染一个 composite item（P1 只实现 3 种，其余 fallback 成 bigword）。
 * 所有尺寸按短边比例 S —— 9:16 与 16:9 共用一套版式。
 */
type Params = Record<string, any>;

export const Bigword: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.35 * fps) });
  const scale = interpolate(p, [0, 1], [0.96, 1]);
  const opacity = interpolate(p, [0, 1], [0, 1]);

  const lines: Array<{ text: string; color?: string }> = params.lines ?? [{ text: String(params.text ?? '') }];
  const size = cardFontSize(lines.length, { width, height }) / Math.min(width, height);

  return (
    <AbsoluteFill style={{ backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: `scale(${scale})`, opacity, textAlign: 'center', padding: `0 ${0.08 * width}px` }}>
        {params.kicker ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: '#8b949e', letterSpacing: 4, marginBottom: 0.02 * S }}>
            {params.kicker}
          </div>
        ) : null}
        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              fontFamily: 'sans-serif',
              fontWeight: 900,
              fontSize: size * S,
              lineHeight: 1.25,
              color: l.color === 'accent' ? accent : '#F5F5F3',
            }}
          >
            {l.text}
          </div>
        ))}
        {params.sub ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.042 * S, color: '#8b949e', marginTop: 0.03 * S }}>{params.sub}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

export const Stat: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.4 * fps) });
  const rise = interpolate(p, [0, 1], [40, 0]);

  return (
    <AbsoluteFill style={{ backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: `translateY(${rise}px)`, textAlign: 'center', padding: `0 ${0.08 * width}px` }}>
        {params.kicker ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: '#8b949e', letterSpacing: 4 }}>{params.kicker}</div>
        ) : null}
        <div style={{ fontFamily: 'sans-serif', fontSize: 0.04 * S, color: '#8b949e', marginTop: 0.02 * S }}>{params.title}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', marginTop: 0.03 * S }}>
          <span style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.19 * S, color: accent, lineHeight: 1 }}>
            {params.value}
          </span>
          <span style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 0.06 * S, color: '#F5F5F3', marginLeft: 0.012 * S }}>
            {params.suffix}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const ChapterTitle: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.3 * fps) });
  return (
    <AbsoluteFill style={{ backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ opacity: p, textAlign: 'left', width: '76%' }}>
        <div style={{ width: 0.016 * S, height: 0.07 * S, background: accent, marginBottom: 0.02 * S }} />
        <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: accent, letterSpacing: 6 }}>{params.kicker ?? '章节'}</div>
        <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.1 * S, color: '#F5F5F3', marginTop: 0.015 * S, lineHeight: 1.2 }}>
          {params.title}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 字幕：底部安全区内单行/两行 */
export const Caption: React.FC<{ cues: any[]; accent?: string }> = ({ cues, accent = '#3DFF7C' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const t = f / fps;
  const cue = cues.find((c) => t >= c.from && t < c.to);
  if (!cue) return null;
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 0.14 * height }}>
      <div
        style={{
          maxWidth: '84%',
          textAlign: 'center',
          fontFamily: 'sans-serif',
          fontWeight: 700,
          fontSize: 0.06 * S,
          lineHeight: 1.3,
          color: '#ffffff',
          textShadow: '0 2px 8px rgba(0,0,0,0.9)',
        }}
      >
        {cue.text}
      </div>
    </AbsoluteFill>
  );
};

export function renderItem(item: any, accent?: string): React.ReactNode {
  const params = item?.params ?? {};
  switch (item?.kind) {
    case 'stat':
      return <Stat params={params} accent={accent} />;
    case 'title':
      return <ChapterTitle params={params} accent={accent} />;
    case 'bigword':
    default:
      return <Bigword params={params} accent={accent} />;
  }
}
