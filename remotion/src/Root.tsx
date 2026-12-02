import React from 'react';
import { Composition } from 'remotion';
import { Clip } from './Clip';

export const Root: React.FC = () => (
  <>
    {/* 最小 Clip：1080x1920 / 30fps / 90 帧。后续会加 16:9 变体。 */}
    <Composition
      id="Clip"
      component={Clip as any}
      durationInFrames={90}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ text: '这是第一张基线帧' }}
    />
  </>
);
