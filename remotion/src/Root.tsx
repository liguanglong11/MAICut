import React from 'react';
import { Composition } from 'remotion';
import { Clip, Film, totalFrames, type ClipProps } from './Clip';

const FPS = 30;
const W = 1080;
const H = 1920;

export const Root: React.FC = () => (
  <>
    {/* 单镜：本地时间从 0 起，不带任何全片属性 */}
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

    {/* 两镜整片：全片渲染基线 */}
    <Composition
      id="Film"
      component={Film as any}
      durationInFrames={180}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ clips: [] } as any}
      calculateMetadata={({ props }: any) => ({
        durationInFrames: Math.max(1, totalFrames(props?.clips ?? [], FPS)),
        fps: FPS,
        width: W,
        height: H,
      })}
    />
  </>
);
