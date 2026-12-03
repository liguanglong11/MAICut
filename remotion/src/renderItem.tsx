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


/** 左右对比：竖屏上下叠，横屏左右分栏 */
export const Compare: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const land = width > height;
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.4 * fps) });
  const dx = interpolate(p, [0, 1], [16, 0]);

  const Panel: React.FC<{ side: 'left' | 'right' }> = ({ side }) => {
    const data = side === 'left' ? params.left : params.right;
    const on = side === 'right';
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 0.02 * S,
          padding: `${0.05 * S}px ${0.06 * S}px`,
          background: on ? 'rgba(61,255,124,0.10)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${on ? 'rgba(61,255,124,0.45)' : 'rgba(255,255,255,0.08)'}`,
          borderRadius: 0.02 * S,
          opacity: interpolate(p, [0, 1], [0, 1]),
        }}
      >
        <div style={{ fontFamily: 'sans-serif', fontSize: 0.028 * S, letterSpacing: 4, color: on ? accent : '#A8A8A4' }}>
          {data?.label ?? ''}
        </div>
        <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.075 * S, color: on ? accent : '#F5F5F3', textAlign: 'center', lineHeight: 1.25 }}>
          {data?.text ?? ''}
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: land ? 'row' : 'column', gap: 0.03 * S, width: '86%', height: '62%', transform: `translateY(${dx}px)` }}>
        <Panel side="left" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', minWidth: 0.06 * S, minHeight: 0.05 * S, color: '#6B6B67', fontSize: 0.024 * S, letterSpacing: 2 }}>
          {params.vs ?? 'VS'}
        </div>
        <Panel side="right" />
      </div>
    </AbsoluteFill>
  );
};

/** 逐条揭晓：按 staggerSec 依次点亮，当前项用强调色 */
export const Reveal: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const items: string[] = params.items ?? [];
  const stagger = Math.max(0.1, Number(params.staggerSec ?? 0.5));
  const active = Math.min(items.length - 1, Math.floor(f / (stagger * fps)));

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '82%' }}>
        {params.title ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.032 * S, color: '#A8A8A4', letterSpacing: 3, marginBottom: 0.035 * S, textAlign: 'left' }}>
            {params.title}
          </div>
        ) : null}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0.025 * S }}>
          {items.map((t, i) => {
            const on = i <= active;
            const cur = i === active;
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  gap: 0.02 * S,
                  alignItems: 'baseline',
                  opacity: on ? 1 : 0.18,
                  transform: cur ? 'translateX(0)' : 'translateX(-6px)',
                  transition: 'none',
                }}
              >
                <span style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.04 * S, color: cur ? accent : '#6B6B67', minWidth: 0.05 * S }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 0.062 * S, color: cur ? accent : '#F5F5F3', lineHeight: 1.3 }}>
                  {t}
                </span>
              </div>
            );
          })}
        </div>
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
    case 'compare':
      return <Compare params={params} accent={accent} />;
    case 'reveal':
      return <Reveal params={params} accent={accent} />;
    case 'bigword':
    default:
      return <Bigword params={params} accent={accent} />;
  }
}
