import React from 'react';
import { cardFontSize } from '../../src/render/layout';
import { Card2 } from './vendor/cards2';
import { fontFamilyOf } from './vendor/fonts';
import { AbsoluteFill, Img, Loop, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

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
  const variant = String(params.variant ?? 'bar');
  const bg = params.bg ? String(params.bg) : '';
  const overlay = Number(params.overlay ?? 0.55);

  const layered = bg ? (
    <>
      <Img src={staticFile(bg)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,${Math.max(0.15, overlay - 0.2)}) 0%, rgba(0,0,0,${overlay}) 55%, rgba(0,0,0,${Math.min(0.95, overlay + 0.25)}) 100%)` }} />
    </>
  ) : null;

  const body =
    variant === 'center' ? (
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: p }}>
        <div style={{ textAlign: 'center', width: '84%' }}>
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.028 * S, color: accent, letterSpacing: 8 }}>{params.kicker ?? ''}</div>
          <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.115 * S, color: '#F5F5F3', lineHeight: 1.2, marginTop: 0.02 * S }}>{params.title}</div>
          <div style={{ width: 0.16 * S, height: 0.005 * S, background: accent, margin: `${0.035 * S}px auto 0` }} />
        </div>
      </AbsoluteFill>
    ) : variant === 'minimal' ? (
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: p }}>
        <div style={{ textAlign: 'center', width: '80%' }}>
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.022 * S, color: '#A8A8A4', letterSpacing: 12 }}>{params.kicker ?? ''}</div>
          <div style={{ fontFamily: 'sans-serif', fontWeight: 400, fontSize: 0.1 * S, color: '#F5F5F3', lineHeight: 1.35, marginTop: 0.04 * S, letterSpacing: 2 }}>{params.title}</div>
        </div>
      </AbsoluteFill>
    ) : (
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ opacity: p, textAlign: 'left', width: '76%' }}>
          <div style={{ width: 0.016 * S, height: 0.07 * S, background: accent, marginBottom: 0.02 * S }} />
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: accent, letterSpacing: 6 }}>{params.kicker ?? '章节'}</div>
          <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.1 * S, color: '#F5F5F3', marginTop: 0.015 * S, lineHeight: 1.2 }}>
            {params.title}
          </div>
        </div>
      </AbsoluteFill>
    );

  if (!bg) return body;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {layered}
      {body}
    </AbsoluteFill>
  );
};

/** 字幕：底部安全区内单行/两行 */
const FONT_FAMILIES: Record<string, string> = {
  CnBlack: '"Noto Sans CJK SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
  SourceHanSans: '"Source Han Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif',
  SourceHanSerif: '"Source Han Serif SC","Noto Serif CJK SC","Songti SC",serif',
  Inter: 'Inter,"SF Pro Display","Helvetica Neue",sans-serif',
  system: '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif',
};

export const Caption: React.FC<{ cues: any[]; accent?: string; bilingual?: boolean; style?: any; karaoke?: boolean; inAnim?: string; outAnim?: string }> = ({ cues, accent = '#3DFF7C', bilingual = true, style, karaoke = false, inAnim = 'none', outAnim = 'none' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const t = f / fps;
  const cue = cues.find((c) => t >= c.from && t < c.to);
  if (!cue) return null;
  const en = bilingual && cue.bilingual !== false ? String(cue.textEn ?? '').trim() : '';
  const st = { ...(style ?? {}), ...(cue.style ?? {}) };
  const hex = (c: string) => {
    const m = /^#([0-9a-f]{6})$/i.exec(String(c));
    if (!m) return '0,0,0';
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  };
  const bgOpacity = Number(st.bgOpacity ?? 0);
  const tRel = t - Number(cue.from);
  const tLeft = Number(cue.to) - t;
  const ANIM = 0.3;
  const inP = Math.min(1, Math.max(0, tRel / ANIM));
  const outP = Math.min(1, Math.max(0, tLeft / ANIM));
  const animStyle: React.CSSProperties = {};
  if (inAnim === 'fade') animStyle.opacity = inP;
  else if (inAnim === 'slideUp') { animStyle.opacity = inP; animStyle.transform = `translateY(${(1 - inP) * 0.02 * S}px)`; }
  else if (inAnim === 'slideDown') { animStyle.opacity = inP; animStyle.transform = `translateY(${-(1 - inP) * 0.02 * S}px)`; }
  else if (inAnim === 'pop') { animStyle.opacity = inP; animStyle.transform = `scale(${0.92 + 0.08 * inP})`; }
  if (outAnim === 'fade') animStyle.opacity = Math.min(Number(animStyle.opacity ?? 1), outP);
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 0.14 * height }}>
      <div
        style={{
          ...animStyle,
          maxWidth: '84%',
          whiteSpace: 'nowrap',
          fontFamily: fontFamilyOf(String(st.font ?? 'CnBlack')),
          fontWeight: Number(st.fontWeight ?? 700),
          fontSize: (en ? 0.055 : Number(st.sizePct ?? 0.06)) * S,
          lineHeight: 1.25,
          color: String(st.color ?? '#ffffff'),
          textAlign: (st.align as any) ?? 'center',
          ...(st.shadow === false ? {} : { textShadow: '0 2px 8px rgba(0,0,0,0.9)' }),
          ...(Number(st.strokePct ?? 0) > 0
            ? { WebkitTextStroke: `${(Number(st.strokePct) * S).toFixed(1)}px ${st.strokeColor ?? '#000000'}` }
            : {}),
        }}
      >
        <div
          style={{
            display: 'inline-block',
            ...(bgOpacity > 0
              ? {
                  background: `rgba(${hex(String(st.bgColor ?? '#000000'))},${bgOpacity})`,
                  borderRadius: Number(st.bgRadius ?? 0.2) * S,
                  padding: `${0.006 * S}px ${0.02 * S}px`,
                }
              : {}),
          }}
        >
          {karaoke ? (() => {
            const tRel = t - Number(cue.from);
            const words: any[] = Array.isArray(cue.words) ? cue.words : [];
            if (words.length > 1) {
              return (
                <>
                  {words.map((w, i) => {
                    const dur = Math.max(0.001, Number(w.to) - Number(w.from));
                    const p = Math.min(1, Math.max(0, (tRel - Number(w.from)) / dur));
                    const n = Math.floor(p * String(w.w).length);
                    return (
                      <span key={i}>
                        <span style={{ color: accent, fontWeight: 800 }}>{String(w.w).slice(0, n)}</span>
                        <span>{String(w.w).slice(n)}</span>
                      </span>
                    );
                  })}
                </>
              );
            }
            const text = String(cue.text ?? '');
            const span = Math.max(0.001, Number(cue.to) - Number(cue.from));
            const p = Math.min(1, Math.max(0, (t - Number(cue.from)) / span));
            const n = Math.floor(p * text.length);
            return (
              <>
                <span style={{ color: accent, fontWeight: 800 }}>{text.slice(0, n)}</span>
                <span>{text.slice(n)}</span>
              </>
            );
          })() : (() => {
            const marks: string[] = Array.isArray(cue.highlights) ? cue.highlights.filter(Boolean).slice(0, 10) : [];
            if (!marks.length) return cue.text;
            const sorted = [...marks].sort((a, b) => b.length - a.length);
            const esc = sorted.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
            const re = new RegExp(`(${esc})`, 'g');
            return String(cue.text).split(re).map((part, i) =>
              sorted.includes(part)
                ? <span key={i} style={{ color: accent, fontWeight: 800 }}>{part}</span>
                : <span key={i}>{part}</span>,
            );
          })()}
        </div>
        {en ? (
          <div style={{ fontSize: 0.038 * S, fontWeight: 500, color: '#E6E6E0', marginTop: 0.006 * S }}>
            {en}
          </div>
        ) : null}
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


/** 柱状 / 折线图 */
export const Chart: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const series: Array<{ label: string; value: number }> = params.series ?? [];
  const max = Math.max(1, ...series.map((s) => Math.abs(s.value)));
  const grow = interpolate(f, [0, Math.round(0.8 * fps)], [0, 1], { extrapolateRight: 'clamp' });
  const W = 800;
  const H = 480;
  const baseY = 400;
  const chartH = 300;
  const n = Math.max(1, series.length);
  const step = 700 / n;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '88%' }}>
        {params.title ? (
          <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.055 * S, color: '#F5F5F3', marginBottom: 0.02 * S }}>
            {params.title}
          </div>
        ) : null}
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }}>
          <line x1="40" y1={baseY} x2={W - 20} y2={baseY} stroke="rgba(255,255,255,.18)" strokeWidth="2" />
          {params.type === 'line' ? (
            <>
              <polyline
                fill="none"
                stroke={accent}
                strokeWidth="6"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={series
                  .map((s, i) => {
                    const x = 70 + i * step + step / 2;
                    const y = baseY - (Math.abs(s.value) / max) * chartH * grow;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {series.map((s, i) => {
                const x = 70 + i * step + step / 2;
                const y = baseY - (Math.abs(s.value) / max) * chartH * grow;
                return <circle key={i} cx={x} cy={y} r="9" fill={accent} />;
              })}
            </>
          ) : (
            series.map((s, i) => {
              const bw = step * 0.46;
              const x = 70 + i * step + (step - bw) / 2;
              const h = (Math.abs(s.value) / max) * chartH * grow;
              return <rect key={i} x={x} y={baseY - h} width={bw} height={h} rx="8" fill={accent} opacity={i === series.length - 1 ? 1 : 0.72} />;
            })
          )}
          {series.map((s, i) => {
            const x = 70 + i * step + step / 2;
            const h = (Math.abs(s.value) / max) * chartH * grow;
            return (
              <g key={`l${i}`}>
                <text x={x} y={baseY - h - 16} textAnchor="middle" fill="#F5F5F3" fontSize="26" fontFamily="sans-serif" fontWeight="700">
                  {s.value}
                  {params.unit ?? ''}
                </text>
                <text x={x} y={baseY + 44} textAnchor="middle" fill="#A8A8A4" fontSize="24" fontFamily="sans-serif">
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </AbsoluteFill>
  );
};

/** PPT 式整页：标题 + 条目（编号/标题/描述） */
export const Slide: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const items: any[] = params.items ?? [];
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '84%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0.02 * S, marginBottom: 0.04 * S }}>
          <div style={{ width: 0.014 * S, height: 0.06 * S, background: accent }} />
          <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.062 * S, color: '#F5F5F3' }}>{params.title ?? ''}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0.028 * S }}>
          {items.map((it, i) => (
            <div key={i} style={{ display: 'flex', gap: 0.025 * S, alignItems: 'baseline', borderBottom: '1px solid rgba(255,255,255,.07)', paddingBottom: 0.018 * S }}>
              <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.034 * S, color: accent, minWidth: 0.06 * S }}>{it.no ?? String(i + 1).padStart(2, '0')}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 0.042 * S, color: '#F5F5F3' }}>{it.title}</div>
                {it.desc ? <div style={{ fontFamily: 'sans-serif', fontSize: 0.028 * S, color: '#A8A8A4', marginTop: 4 }}>{it.desc}</div> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 静图缓慢推拉（Ken Burns） */
export const StillKenBurns: React.FC<{ params: Params }> = ({ params }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = Math.min(1, Math.max(0, f / Math.max(1, durationInFrames - 1)));
  const z = interpolate(t, [0, 1], [Number(params.zoomFrom ?? 1), Number(params.zoomTo ?? 1.08)]);
  const src = String(params.src ?? '');
  if (!src) return null;
  return (
    <AbsoluteFill>
      <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z})` }} />
    </AbsoluteFill>
  );
};


/** B-roll：全屏素材视频（压暗，字幕仍由 caption 层）；短素材可循环 */
export const Broll: React.FC<{ params: Params }> = ({ params }) => {
  const src = String(params.src ?? '');
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const S = Math.min(width, height);
  const startFrom = Math.max(0, Math.round(Number(params.startFromSec ?? 0) * fps));
  const bmotion = motionStyle(params, useCurrentFrame(), durationInFrames);
  const loopFrames = Math.max(1, Math.round(Number(params.clipDurSec ?? 0) * fps));
  const video = (
    <OffthreadVideo
      src={staticFile(src)}
      muted
      startFrom={startFrom}
      playbackRate={Number(params.speed ?? 1)}
      style={{ width: '100%', height: '100%', objectFit: (params.fit as any) ?? 'cover', filter: `brightness(${(1 - Number(params.dim ?? 0.3)).toFixed(2)})`, ...bmotion }}
    />
  );
  if (!src) {
    return (
      <AbsoluteFill style={{ backgroundColor: '#111', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ color: '#8A8A85', fontFamily: 'sans-serif', fontSize: 0.03 * S }}>B-roll：设置 params.src</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      {params.loop && Number(params.clipDurSec ?? 0) > 0 ? (
        <Loop durationInFrames={loopFrames}>{video}</Loop>
      ) : (
        video
      )}
    </AbsoluteFill>
  );
};

function motionStyle(params: Params, frame: number, durationInFrames: number): React.CSSProperties {
  const from = Number(params.zoomFrom ?? 1);
  const to = Number(params.zoomTo ?? 1);
  if (Math.abs(from - 1) < 1e-6 && Math.abs(to - 1) < 1e-6) return {};
  const t = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  const eased = t * t * (3 - 2 * t);
  return { transform: `scale(${(from + (to - from) * eased).toFixed(4)})`, transformOrigin: 'center center' };
}

/** 口播：全屏人像视频 + 底部压暗（字幕在 caption 层） */
export const Talking: React.FC<{ params: Params }> = ({ params }) => {
  const src = String(params.src ?? '');
  const frameDir = String(params.frameDir ?? '');
  const cur = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const S = Math.min(useVideoConfig().width, useVideoConfig().height);
  const motion = motionStyle(params, cur, durationInFrames);
  const startFrom = Math.max(0, Math.round(Number(params.startFromSec ?? 0) * fps));
  if (!src && !frameDir) {
    return (
      <AbsoluteFill style={{ backgroundColor: '#111', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ color: '#8A8A85', fontFamily: 'sans-serif', fontSize: 0.03 * S }}>口播素材：设置 params.src</div>
      </AbsoluteFill>
    );
  }
  if (frameDir) {
    const count = Math.max(1, Number(params.frameCount ?? 1));
    const idx = Math.min(count, cur + 1);
    return (
      <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
        <Img
          src={staticFile(`${frameDir}/f_${String(idx).padStart(4, '0')}.jpg`)}
          style={{
            width: '100%', height: '100%', objectFit: (params.fit as any) ?? 'cover',
            filter: `brightness(${(1 - Number(params.dim ?? 0.12)).toFixed(2)})`,
            borderRadius: Number(params.round ?? 0),
            ...motion,
          }}
        />
        <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)' }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <OffthreadVideo
        src={staticFile(src)}
        muted
        startFrom={startFrom}
        style={{
          width: '100%',
          height: '100%',
          objectFit: (params.fit as any) ?? 'cover',
          filter: `brightness(${(1 - Number(params.dim ?? 0.12)).toFixed(2)})`,
          borderRadius: Number(params.round ?? 0),
          ...motion,
        }}
      />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)' }} />
    </AbsoluteFill>
  );
};

/** 画中画：背景图 + 角上圆形/圆角人像 */
export const Pip: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { width, height, fps } = useVideoConfig();
  const startFrom = Math.max(0, Math.round(Number(params.startFromSec ?? 0) * fps));
  const S = Math.min(width, height);
  const bg = String(params.bg ?? '');
  const src = String(params.src ?? '');
  const size = Number(params.size ?? 0.3) * S;
  const box = Math.round(size);
  const corner = String(params.corner ?? 'br');
  const pos: React.CSSProperties =
    corner === 'bl' ? { left: S * 0.05, bottom: S * 0.12 }
    : corner === 'tr' ? { right: S * 0.05, top: S * 0.08 }
    : corner === 'tl' ? { left: S * 0.05, top: S * 0.08 }
    : { right: S * 0.05, bottom: S * 0.12 };
  return (
    <AbsoluteFill style={{ backgroundColor: '#0D0D0D' }}>
      {bg ? <Img src={staticFile(bg)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
      <AbsoluteFill style={{ background: `rgba(0,0,0,${Number(params.dim ?? 0.25)})` }} />
      <div style={{ position: 'absolute', width: box, height: box, borderRadius: Number(params.radius ?? 999), overflow: 'hidden', border: `3px solid ${accent}`, boxShadow: '0 12px 40px rgba(0,0,0,.5)', ...pos }}>
        {src ? (
          <OffthreadVideo src={staticFile(src)} muted startFrom={startFrom} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <AbsoluteFill style={{ background: '#1A1A1A', justifyContent: 'center', alignItems: 'center' }}>
            <div style={{ color: '#8A8A85', fontFamily: 'sans-serif', fontSize: box * 0.08 }}>人像</div>
          </AbsoluteFill>
        )}
      </div>
    </AbsoluteFill>
  );
};

/** 多指标数据卡：2–4 个 KPI 方块 */
export const DataCard: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const items: any[] = params.items ?? [];
  const pop = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.4 * fps) });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '84%', transform: `scale(${interpolate(pop, [0, 1], [0.97, 1])})` }}>
        {params.title ? (
          <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.05 * S, color: '#F5F5F3', marginBottom: 0.03 * S }}>
            {params.title}
          </div>
        ) : null}
        <div style={{ display: 'grid', gridTemplateColumns: items.length >= 3 ? '1fr 1fr' : '1fr 1fr', gap: 0.02 * S }}>
          {items.map((it, i) => (
            <div
              key={i}
              style={{
                background: i === 0 ? 'rgba(61,255,124,0.10)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${i === 0 ? 'rgba(61,255,124,0.45)' : 'rgba(255,255,255,0.08)'}`,
                borderRadius: 0.02 * S,
                padding: `${0.035 * S}px ${0.03 * S}px`,
              }}
            >
              <div style={{ fontFamily: 'sans-serif', fontSize: 0.026 * S, color: '#A8A8A4', marginBottom: 0.008 * S }}>{it.label}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.075 * S, color: i === 0 ? accent : '#F5F5F3', lineHeight: 1.1 }}>
                  {String(it.value)}
                </span>
                {it.unit ? <span style={{ fontFamily: 'sans-serif', fontSize: 0.028 * S, color: '#A8A8A4' }}>{it.unit}</span> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 时间轴：横向节点，按帧依次点亮 */
export const Timeline: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const items: any[] = params.items ?? [];
  const n = Math.max(1, items.length);
  const active = Math.min(n - 1, Math.floor((f / Math.max(1, fps * 1.2)) * n));
  const PAD = 9; // 左右留白，避免首尾标签出界
  const SPAN = 100 - PAD * 2;
  const pos = (i: number) => PAD + (n <= 1 ? SPAN / 2 : (i / (n - 1)) * SPAN);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%' }}>
        {params.title ? (
          <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.05 * S, color: '#F5F5F3', marginBottom: 0.05 * S }}>
            {params.title}
          </div>
        ) : null}
        <div style={{ position: 'relative', height: 0.18 * S, display: 'flex', alignItems: 'center' }}>
          <div style={{ position: 'absolute', left: `${PAD}%`, right: `${PAD}%`, height: 2, background: 'rgba(255,255,255,.14)' }} />
          <div style={{ position: 'absolute', left: `${PAD}%`, height: 2, width: `${(n <= 1 ? 0 : (active / (n - 1)) * SPAN)}%`, background: accent }} />
          {items.map((it, i) => {
            const on = i <= active;
            return (
              <div key={i} style={{ position: 'absolute', left: `${pos(i)}%`, transform: 'translateX(-50%)', textAlign: 'center' }}>
                <div style={{ width: 0.022 * S, height: 0.022 * S, borderRadius: 999, background: on ? accent : '#4A4A46', margin: '0 auto' }} />
                <div style={{ marginTop: 0.012 * S, fontFamily: 'sans-serif', fontWeight: 700, fontSize: 0.028 * S, color: on ? accent : '#6B6B67', whiteSpace: 'nowrap' }}>
                  {it.time}
                </div>
                <div style={{ fontFamily: 'sans-serif', fontSize: 0.026 * S, color: on ? '#F5F5F3' : '#6B6B67', whiteSpace: 'nowrap' }}>
                  {it.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 公式卡：大表达式 + 逐项点亮的词条 */
export const Formula: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const terms: string[] = params.terms ?? [];
  const active = Math.min(terms.length, Math.floor(f / Math.max(0.2, fps * 0.4)));

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%', textAlign: 'center' }}>
        {params.title ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: '#A8A8A4', letterSpacing: 3, marginBottom: 0.03 * S }}>
            {params.title}
          </div>
        ) : null}
        <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.068 * S, color: '#F5F5F3', lineHeight: 1.3 }}>
          {params.expression}
        </div>
        {terms.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 0.015 * S, justifyContent: 'center', marginTop: 0.04 * S }}>
            {terms.map((t, i) => (
              <span
                key={i}
                style={{
                  padding: `${0.008 * S}px ${0.018 * S}px`,
                  borderRadius: 999,
                  border: `1px solid ${i < active ? 'rgba(61,255,124,0.5)' : 'rgba(255,255,255,0.1)'}`,
                  background: i < active ? 'rgba(61,255,124,0.1)' : 'transparent',
                  color: i < active ? accent : '#6B6B67',
                  fontFamily: 'sans-serif',
                  fontSize: 0.028 * S,
                }}
              >
                {t}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};


/** 动态字：逐字蹦出 */
export const Kinetic: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const lines: Array<{ text: string; color?: string }> = params.lines ?? [];
  const stagger = Math.max(0.01, Number(params.staggerSec ?? 0.06)) * fps;
  let idx = 0;
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: `0 ${0.07 * width}px` }}>
      <div style={{ textAlign: 'center' }}>
        {lines.map((l, li) => (
          <div key={li} style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.125 * S, lineHeight: 1.25, color: l.color === 'accent' ? accent : '#F5F5F3' }}>
            {[...l.text].map((ch, ci) => {
              const p = spring({ frame: f - (idx + ci) * stagger, fps, config: { damping: 200 }, durationInFrames: Math.round(0.3 * fps) });
              return (
                <span key={ci} style={{ display: 'inline-block', opacity: p, transform: `translateY(${interpolate(p, [0, 1], [18, 0])}px)` }}>
                  {ch}
                </span>
              );
            })}
            {(() => {
              idx += [...l.text].length;
              return null;
            })()}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** 新闻式大字：快讯 + 标题 + 时间 */
export const BigNews: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.35 * fps) });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '84%', opacity: p, transform: `translateY(${interpolate(p, [0, 1], [14, 0])}px)` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0.012 * S, marginBottom: 0.025 * S }}>
          <span style={{ background: accent, color: '#0A0A0A', fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.024 * S, padding: `${0.004 * S}px ${0.012 * S}px`, borderRadius: 4 }}>
            {params.kicker ?? '快讯'}
          </span>
          {params.time ? <span style={{ fontFamily: 'sans-serif', fontSize: 0.024 * S, color: '#6B6B67' }}>{params.time}</span> : null}
        </div>
        <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.105 * S, lineHeight: 1.25, color: '#F5F5F3' }}>{params.title}</div>
        <div style={{ height: 0.006 * S, width: '38%', background: accent, marginTop: 0.03 * S }} />
      </div>
    </AbsoluteFill>
  );
};

/** 结构图：中心节点 + 下方分支 */
export const Diagram: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const nodes: any[] = params.nodes ?? [];
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.45 * fps) });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%' }}>
        {params.title ? <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.045 * S, color: '#F5F5F3', marginBottom: 0.03 * S }}>{params.title}</div> : null}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ padding: `${0.018 * S}px ${0.03 * S}px`, border: `1px solid ${accent}`, background: 'rgba(61,255,124,.1)', borderRadius: 0.015 * S, fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.04 * S, color: accent }}>
            {params.center}
          </div>
          <div style={{ width: 2, height: 0.05 * S, background: 'rgba(255,255,255,.2)' }} />
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', position: 'relative' }}>
            <div style={{ position: 'absolute', top: 0, left: '12%', right: '12%', height: 2, background: 'rgba(255,255,255,.2)' }} />
            {nodes.map((nd, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: p }}>
                <div style={{ width: 2, height: 0.03 * S, background: 'rgba(255,255,255,.2)' }} />
                <div style={{ padding: `${0.014 * S}px ${0.02 * S}px`, border: '1px solid rgba(255,255,255,.14)', borderRadius: 0.012 * S, background: 'rgba(255,255,255,.04)', textAlign: 'center', minWidth: '82%' }}>
                  <div style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 0.03 * S, color: '#F5F5F3' }}>{nd.label}</div>
                  {nd.desc ? <div style={{ fontFamily: 'sans-serif', fontSize: 0.023 * S, color: '#A8A8A4', marginTop: 2 }}>{nd.desc}</div> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 字体样张：多族 × 多字重 */
export const FontSpec: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const families: string[] = params.families ?? ['PingFang SC'];
  const sample = String(params.sample ?? '永字八法 Aa 123');
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%' }}>
        {params.title ? <div style={{ fontFamily: 'sans-serif', fontSize: 0.03 * S, color: '#A8A8A4', letterSpacing: 3, marginBottom: 0.03 * S }}>{params.title}</div> : null}
        {families.map((fam, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 0.02 * S, borderBottom: '1px solid rgba(255,255,255,.07)', paddingBottom: 0.015 * S, marginBottom: 0.02 * S }}>
            <div style={{ fontFamily: 'sans-serif', fontSize: 0.024 * S, color: '#6B6B67', minWidth: 0.16 * S }}>{fam} · {i === 0 ? 900 : i === 1 ? 600 : 400}</div>
            <div style={{ fontFamily: `"${fam}", sans-serif`, fontWeight: i === 0 ? 900 : i === 1 ? 600 : 400, fontSize: 0.055 * S, color: i === 0 ? accent : '#F5F5F3' }}>{sample}</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** 波形卡：静态波形 + 播放头 */
export const WaveSpec: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { fps, width, height } = useVideoConfig();
  const f = useCurrentFrame();
  const S = Math.min(width, height);
  const n = Math.max(8, Number(params.bars ?? 40));
  const play = Math.min(1, f / Math.max(1, 3 * fps));
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%' }}>
        {params.title ? <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.045 * S, color: '#F5F5F3', marginBottom: 0.03 * S }}>{params.title}</div> : null}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 0.004 * S, height: 0.16 * S }}>
          {Array.from({ length: n }).map((_, i) => {
            const h = 0.02 * S + Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)) * 0.11 * S;
            const passed = i / n <= play;
            return <div key={i} style={{ flex: 1, height: h, background: passed ? accent : 'rgba(255,255,255,.18)', borderRadius: 2 }} />;
          })}
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${play * 100}%`, width: 2, background: '#F5F5F3' }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 节奏条：不同镜长的切点密度对比 */
export const Rhythm: React.FC<{ params: Params; accent?: string }> = ({ params, accent = '#3DFF7C' }) => {
  const { width, height } = useVideoConfig();
  const S = Math.min(width, height);
  const rows: any[] = params.rows ?? [];
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '86%' }}>
        {params.title ? <div style={{ fontFamily: 'sans-serif', fontWeight: 800, fontSize: 0.045 * S, color: '#F5F5F3', marginBottom: 0.03 * S }}>{params.title}</div> : null}
        {rows.map((r, i) => (
          <div key={i} style={{ marginBottom: 0.03 * S }}>
            <div style={{ fontFamily: 'sans-serif', fontSize: 0.026 * S, color: '#A8A8A4', marginBottom: 6 }}>{r.label}</div>
            <div style={{ display: 'flex', gap: 3 }}>
              {Array.from({ length: Math.max(2, Number(r.beats ?? 4)) }).map((_, k) => (
                <div key={k} style={{ flex: 1, height: 0.02 * S, background: i === 0 ? accent : 'rgba(255,255,255,.28)', borderRadius: 2, opacity: i === 0 ? 1 : 0.7 }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** v49 Card2 适配：bigword/title/slide 自动映射到原包 12 版式；item.card 显式优先。 */
export function cardForItem(item: any): any | null {
  if (item?.card?.layout) return item.card;
  const p = item?.params ?? {};
  if (item?.kind === 'bigword' || item?.kind === 'kinetic') {
    const lines = (Array.isArray(p.lines) ? p.lines : []).map((l: any) => String(l?.text ?? '')).filter(Boolean);
    if (lines.length > 1) return { layout: 'list_line', title: lines[0], items: lines.slice(1) };
    return { layout: 'big_dark', title: lines[0] ?? String(p.title ?? ''), sub: String(p.sub ?? '') };
  }
  if (item?.kind === 'title') return { layout: 'big_dark', title: String(p.title ?? ''), sub: String(p.kicker ?? '') };
  if (item?.kind === 'slide') {
    const items = (Array.isArray(p.items) ? p.items : []).map((it: any) => String(it?.title ?? it?.text ?? it ?? '')).filter(Boolean);
    return { layout: 'list_line', title: String(p.title ?? ''), items };
  }
  if (item?.kind === 'stat') return { layout: 'big_dark', title: String(p.title ?? ''), value: String(p.value ?? ''), sub: String(p.suffix ?? '') };
  if (item?.kind === 'compare') return { layout: 'vs_split', title: String(p.title ?? ''), leftLabel: String(p.left?.label ?? 'A'), left: String(p.left?.text ?? ''), rightLabel: String(p.right?.label ?? 'B'), right: String(p.right?.text ?? '') };
  if (item?.kind === 'datacard') {
    const items = (Array.isArray(p.items) ? p.items : []).map((it: any) => [it?.label, it?.value, it?.unit].filter(Boolean).join(' ')).filter(Boolean);
    return { layout: 'list_line', title: String(p.title ?? ''), items };
  }
  if (item?.kind === 'reveal') {
    const items = (Array.isArray(p.items) ? p.items : []).map((x: any) => String(x)).filter(Boolean);
    return { layout: 'list_line', title: String(p.title ?? ''), items };
  }
  if (item?.kind === 'timeline') {
    const items = (Array.isArray(p.items) ? p.items : []).map((it: any) => [it?.time, it?.label].filter(Boolean).join(' ')).filter(Boolean);
    return { layout: 'list_line', title: String(p.title ?? ''), items };
  }
  if (item?.kind === 'bignews') return { layout: 'paper_big', title: String(p.title ?? ''), value: String(p.time ?? ''), sub: String(p.kicker ?? '') };
  return null;
}

function normalizeCard(card: any): any {
  const layout = String(card?.layout ?? 'big_dark');
  if (layout === 'vs_split' && (!String(card.left ?? '').trim() || !String(card.right ?? '').trim())) {
    return { ...card, layout: 'big_dark', title: String(card.title || card.left || card.right || ''), sub: String(card.sub || '') };
  }
  if (layout === 'gauge' && !String(card.value ?? '').trim() && card.pct == null) {
    return { ...card, layout: 'big_dark', title: String(card.title ?? ''), value: String(card.value ?? '') };
  }
  if (layout === 'paper_note' && (!Array.isArray(card.items) || card.items.length < 2)) {
    return { ...card, layout: 'big_dark', title: String(card.title ?? ''), value: String(card.value ?? ''), sub: String(card.sub ?? '') };
  }
  return card;
}

const Card2Shot: React.FC<{ item: any; accent?: string; subCfg?: any; hud?: any; hasBg?: boolean }> = ({ item, accent, subCfg, hud, hasBg }) => {
  const { fps } = useVideoConfig();
  const card = normalizeCard({ ...(cardForItem(item) ?? {}), ...(item?.params?.font ? { font: item.params.font } : {}), ...(item?.params?.fontScale ? { fontScale: item.params.fontScale } : {}), ...(item?.params?.fontWeight ? { fontWeight: item.params.fontWeight } : {}), ...(item?.params?.color ? { color: item.params.color } : {}), ...(item?.params?.offsetX ? { offsetX: item.params.offsetX } : {}), ...(item?.params?.offsetY ? { offsetY: item.params.offsetY } : {}), ...(item?.params?.align ? { align: item.params.align } : {}) });
  if (!card) return null;
  const darkFull = ['big_dark', 'list_line', 'quote_dark', 'gauge', 'collage'].includes(String(card.layout));
  let withBg = (darkFull && !item?.img && !hasBg && card.bgFill === undefined)
    ? { ...card, bgFill: true, sub: card.sub || item?.params?.sub || '' }
    : (hasBg && card.bgFill === true ? { ...card, bgFill: false } : card);
  if (hud?.on) {
    withBg = { ...withBg, avoidCorners: true, hudBrand: hud.brand, hudAuthor: hud.author, hudChapter: hud.chapter, hudTag: hud.tag, hudAvatar: !!hud.avatar, hudProgress: hud.progress !== false };
  }
  const shot = { ...item, card: withBg, ...(subCfg ? { relCues: subCfg.cues } : {}) };
  return <Card2 shot={shot} fps={fps} accent={accent ?? '#3DFF7C'} subCfg={subCfg} />;
};

const TalkingWithCard: React.FC<{ item: any; accent?: string; subCfg?: any; hud?: any }> = ({ item, accent, subCfg, hud }) => {
  const { fps } = useVideoConfig();
  const card = normalizeCard({ ...(item.card ?? {}), ...(item?.params?.font ? { font: item.params.font } : {}), ...(item?.params?.fontScale ? { fontScale: item.params.fontScale } : {}), ...(item?.params?.fontWeight ? { fontWeight: item.params.fontWeight } : {}), ...(item?.params?.color ? { color: item.params.color } : {}), ...(item?.params?.offsetX ? { offsetX: item.params.offsetX } : {}), ...(item?.params?.offsetY ? { offsetY: item.params.offsetY } : {}), ...(item?.params?.align ? { align: item.params.align } : {}) });
  return (
    <AbsoluteFill>
      <Talking params={item.params ?? {}} />
      <Card2 shot={{ ...item, card }} fps={fps} accent={accent ?? '#3DFF7C'} subCfg={subCfg} />
    </AbsoluteFill>
  );
};

export function renderItem(item: any, accent?: string, ctx?: { subCfg?: any; hud?: any; hasBg?: boolean }): React.ReactNode {
  const params = item?.params ?? {};
  switch (item?.kind) {
    case 'stat':
      return <Stat params={params} accent={accent} />;
    case 'bigword':
      return <Card2Shot item={item} accent={accent} subCfg={ctx?.subCfg} hud={ctx?.hud} hasBg={ctx?.hasBg} />;
    case 'title':
      return <Card2Shot item={item} accent={accent} subCfg={ctx?.subCfg} hud={ctx?.hud} hasBg={ctx?.hasBg} />;
    case 'compare':
      return <Compare params={params} accent={accent} />;
    case 'reveal':
      return <Reveal params={params} accent={accent} />;
    case 'chart':
      return <Chart params={params} accent={accent} />;
    case 'slide':
      return <Card2Shot item={item} accent={accent} subCfg={ctx?.subCfg} hud={ctx?.hud} hasBg={ctx?.hasBg} />;
    case 'broll':
      return <Broll params={params} />;
    case 'talking':
      return item.card ? <TalkingWithCard item={item} accent={accent} subCfg={ctx?.subCfg} hud={ctx?.hud} /> : <Talking params={params} />;
    case 'pip':
      return <Pip params={params} accent={accent} />;
    case 'still_kenburns':
      return <StillKenBurns params={params} />;
    case 'datacard':
      return <DataCard params={params} accent={accent} />;
    case 'timeline':
      return <Timeline params={params} accent={accent} />;
    case 'formula':
      return <Formula params={params} accent={accent} />;
    case 'kinetic':
      return <Kinetic params={params} accent={accent} />;
    case 'bignews':
      return <BigNews params={params} accent={accent} />;
    case 'diagram':
      return <Diagram params={params} accent={accent} />;
    case 'fontspec':
      return <FontSpec params={params} accent={accent} />;
    case 'wavespec':
      return <WaveSpec params={params} accent={accent} />;
    case 'rhythm':
      return <Rhythm params={params} accent={accent} />;
    default:
      return <Bigword params={params} accent={accent} />;
  }
}
