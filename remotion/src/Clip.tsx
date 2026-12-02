import React from 'react';
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * 最小 Clip：不依赖任何外部素材，只用代码画。
 * 目的：验证 bundler → Chrome → renderMedia → 拼装 → SSIM 全链路。
 * 后续 18 镜型会逐步迁进来（见 docs/PROJECT.md）。
 */
export type ClipProps = {
  title?: string;
  sub?: string;
  durationInFrames?: number;
};

export const Clip: React.FC<ClipProps> = ({ title = '这是第一张基线帧', sub = '' }) => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const S = Math.min(width, height); // 短边基准（见 docs/画幅预设与多画幅版式.md）

  // 入场：0.35s 内从 0.96 放大到 1，透明度 0→1
  const p = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: Math.round(0.35 * fps) });
  const scale = interpolate(p, [0, 1], [0.96, 1]);
  const opacity = interpolate(p, [0, 1], [0, 1]);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0e12', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: `scale(${scale})`, opacity, textAlign: 'center', padding: `0 ${0.06 * width}px` }}>
        <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 0.09 * S, color: '#e6edf3', letterSpacing: 2 }}>
          {title}
        </div>
        {sub ? (
          <div style={{ fontFamily: 'sans-serif', fontSize: 0.045 * S, color: '#8b949e', marginTop: 0.03 * S }}>{sub}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
