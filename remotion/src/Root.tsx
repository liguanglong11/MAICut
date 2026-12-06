import React from 'react';
import { Composition } from 'remotion';
import { Clip, type ClipProps } from './Clip';
import { Film, totalFramesOf } from './Film';
import { renderItem } from './renderItem';
import { ShotClip, shotFrames } from './ShotClip';
import { PilotCurrent, PilotSource } from './Pilot';

const FPS = 30;
const W = 1080;
const H = 1920;

export const Root: React.FC = () => (
  <>
    {/* 单镜（帧回归用）：纯代码卡，不依赖素材 */}
    <Composition
      id="Clip"
      component={Clip as any}
      durationInFrames={90}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ title: '这是第一张基线帧', sub: '', durationInFrames: 90 } as ClipProps}
      calculateMetadata={({ props }: any) => ({
        durationInFrames: props?.durationInFrames ?? 90,
        fps: FPS,
        width: W,
        height: H,
      })}
    />

    {/* 单镜：按 item 渲染（与 Film 同一条代码路径，供分段渲染用） */}
    <Composition
      id="ClipItem"
      component={(({ item, accent }: any) => <>{renderItem(item, accent)}</>) as any}
      durationInFrames={90}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ item: null } as any}
      calculateMetadata={({ props }: any) => ({
        durationInFrames: Math.max(1, props?.item?.durationInFrames ?? 90),
        fps: FPS,
        width: W,
        height: H,
      })}
    />

    {/* 单镜片段：增量渲染的基本单位（局部时间） */}
    <Composition
      id="ShotClip"
      component={ShotClip as any}
      durationInFrames={90}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ doc: null, shotId: '' } as any}
      calculateMetadata={({ props }: any) => ({
        durationInFrames: shotFrames(props?.doc, props?.shotId),
        fps: props?.doc?.project?.fps ?? FPS,
        width: props?.doc?.project?.width ?? W,
        height: props?.doc?.project?.height ?? H,
      })}
    />

    {/* 整片：按 document 渲染 */}
    <Composition
      id="Film"
      component={Film as any}
      durationInFrames={180}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ doc: null } as any}
      calculateMetadata={({ props }: any) => ({
        durationInFrames: totalFramesOf(props?.doc),
        fps: props?.doc?.project?.fps ?? FPS,
        width: props?.doc?.project?.width ?? W,
        height: props?.doc?.project?.height ?? H,
      })}
    />

    <Composition
      id="PilotSource"
      component={PilotSource as any}
      durationInFrames={90}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ shot: undefined } as any}
    />
    <Composition
      id="PilotCurrent"
      component={PilotCurrent as any}
      durationInFrames={90}
      fps={FPS}
      width={W}
      height={H}
    />
  </>
);
