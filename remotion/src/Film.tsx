import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { Caption, renderItem } from './renderItem';

/**
 * Film：按 document 渲染整片（P1-4）。
 *   - t_video 轨：composite item 按 from 排，kind 决定画面
 *   - t_sub 轨：caption item 按 from 排
 * 目前只吃 composite / caption；video/audio 轨道等 P1 后段。
 */
export type FilmProps = { doc?: any };

export const Film: React.FC<FilmProps> = ({ doc }) => {
  const items: any[] = doc?.items ?? [];
  const accent = doc?.project?.accent;
  const video = items.filter((i) => i.type === 'composite');
  const captions = items.filter((i) => i.type === 'caption');

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {video.map((it) => (
        <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
          {renderItem(it, accent)}
        </Sequence>
      ))}
      {items
        .filter((i) => i.type === 'audio' && i.src)
        .map((it) => (
          <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
            <Audio src={staticFile(it.src)} volume={it.volume ?? 1} />
          </Sequence>
        ))}
      {captions.map((it) => (
        <Sequence key={it.id} from={it.from} durationInFrames={it.durationInFrames}>
          <Caption cues={it.cues ?? []} accent={accent} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

/** 文档总帧数：所有 item 的 from+duration 的最大值 */
export function totalFramesOf(doc: any, fallback = 180): number {
  const items: any[] = doc?.items ?? [];
  if (!items.length) return fallback;
  return Math.max(...items.map((i) => (i.from ?? 0) + (i.durationInFrames ?? 0)));
}
