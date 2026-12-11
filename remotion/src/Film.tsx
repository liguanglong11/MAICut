import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption, renderItem } from './renderItem';
import { resolveLook, filterCss, maskStyle } from './look';
import { Hud } from './Hud';
import { useFontsReady } from './vendor/fonts';

/**
 * Film：按 document 渲染整片（P1-4）。
 *   - t_video 轨：composite item 按 from 排，kind 决定画面
 *   - t_sub 轨：caption item 按 from 排
 * 目前只吃 composite / caption；video/audio 轨道等 P1 后段。
 */
export type FilmProps = { doc?: any };

export const Film: React.FC<FilmProps> = ({ doc }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const items: any[] = doc?.items ?? [];
  const accent = doc?.project?.accent;
  const bgs = items.filter((i) => (i.type === 'video' || i.type === 'image') && i.src);
  const video = items.filter((i) => i.type === 'composite');
  const captions = items.filter((i) => i.type === 'caption');
  const usedFonts = [...new Set([
    'CnBlack',
    ...items.filter((i) => i.type === 'composite').flatMap((i) => [i.params?.font, i.card?.font]),
    ...captions.flatMap((i) => (i.cues ?? []).map((c: any) => c.style?.font)),
  ].filter(Boolean))];
  const fontsSnap = useFontsReady(usedFonts);
  const S = Math.min(doc?.project?.width ?? 1080, doc?.project?.height ?? 1920);
  const subCfgFor = (shot: any) => {
    const cap = captions.find((c: any) => c.from === shot.from);
    if (!cap?.cues?.length) return undefined;
    const cue = cap.cues[0];
    return { cues: cap.cues, size: Math.round(Number(cue?.style?.sizePct ?? 0.06) * S), bottomNorm: 0.14, maxLines: 2, wrap: true };
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {/* 背景层：B-roll + 压暗（保证大字可读） */}
      {bgs.map((it) => (
        <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
          <BgLayer item={it} doc={doc} />
        </Sequence>
      ))}
      {video.map((it) => {
        const style = { filter: filterCss(resolveLook(doc, it)), ...maskStyle(it.mask) } as React.CSSProperties;
        return (
          <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
            <AbsoluteFill style={style}>{renderItem(it, accent, { subCfg: subCfgFor(it), hud: doc?.project?.hud, hasBg: bgs.some((b: any) => b.from === it.from) })}</AbsoluteFill>
          </Sequence>
        );
      })}
      {items
        .filter((i) => i.type === 'audio' && i.src)
        .map((it) => (
          <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
            <Audio
              src={staticFile(it.src)}
              volume={it.volume ?? 1}
              startFrom={Math.round((it.trimIn ?? 0) * fps)}
            />
          </Sequence>
        ))}
      {doc?.project?.dedup?.enabled !== false && doc?.project?.dedup ? <DedupLayer cfg={doc.project.dedup} /> : null}
      {captions.map((it) => (
        <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
          <Caption cues={it.cues ?? []} accent={accent} bilingual={it.bilingual !== false} style={it.style} karaoke={it.karaoke === true} inAnim={it.inAnim} outAnim={it.outAnim} />
        </Sequence>
      ))}
      <Hud hud={doc?.project?.hud} totalSec={durationInFrames / fps} accent={accent} />
      {doc?.project?.fontDebug ? <AbsoluteFill style={{ zIndex: 9999, background: 'rgba(0,0,0,.85)', color: '#fff', padding: 40, fontFamily: 'monospace', fontSize: 22, whiteSpace: 'pre-wrap' }}>{JSON.stringify({ loaded: fontsSnap.loaded, ok: fontsSnap.ok, errors: fontsSnap.errors }, null, 2)}</AbsoluteFill> : null}
    </AbsoluteFill>
  );
};

/** 批量去重层：seed 固定的透明光斑 + 暗角；不碰字幕/卡片。 */
const DedupLayer: React.FC<{ cfg: any }> = ({ cfg }) => {
  const seed = Number(cfg?.seed ?? 42) >>> 0;
  const rand = (k: number) => { const x = Math.sin((seed + k * 1013) * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const strength = Math.max(0, Math.min(0.2, Math.min(0.12, Number(cfg?.strength ?? 0.05))));
  const x = 10 + rand(1) * 80, y = 10 + rand(2) * 80;
  const x2 = 10 + rand(3) * 80, y2 = 10 + rand(4) * 80;
  const hue = rand(5) > 0.5 ? '#FFD27A' : '#7CFFE0';
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: strength, mixBlendMode: 'screen' }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 60% 45% at ${x}% ${y}%, ${hue} 0%, rgba(0,0,0,0) 65%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 45% 35% at ${x2}% ${y2}%, #7C9CFF 0%, rgba(0,0,0,0) 70%)`, opacity: 0.55 }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.35) 100%)` }} />
    </AbsoluteFill>
  );
};

/** 背景层：静态图缓慢推近；视频走 OffthreadVideo */
const BgLayer: React.FC<{ item: any; doc?: any }> = ({ item, doc }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = Math.min(1, Math.max(0, f / Math.max(1, durationInFrames - 1)));
  const scale = 1; // Ken Burns 暂时关闭：软件渲染下每帧重采样太慢（实测 1.3s/帧）
  const style = { filter: filterCss(resolveLook(doc, item)), ...maskStyle(item.mask) } as React.CSSProperties;
  const src = /^https?:/i.test(String(item.src ?? '')) ? String(item.src) : staticFile(String(item.src ?? ''));
  return (
    <AbsoluteFill style={style}>
      {item.type === 'video' ? (
        <OffthreadVideo
          src={src}
          muted
          startFrom={Math.round((item.trimIn ?? 0) * 30)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <Img
          src={src}
          style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` }}
        />
      )}
      {/* 压暗已烘焙进静帧（attach-broll），运行时不再叠加，省一层合成 */}
    </AbsoluteFill>
  );
};

/** 文档总帧数：所有 item 的 from+duration 的最大值 */
export function totalFramesOf(doc: any, fallback = 180): number {
  const items: any[] = doc?.items ?? [];
  if (!items.length) return fallback;
  return Math.max(...items.map((i) => (i.from ?? 0) + (i.durationInFrames ?? 0)));
}
