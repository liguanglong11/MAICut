import React from 'react';
import { AbsoluteFill } from 'remotion';

/**
 * 最小 Clip：不依赖任何外部素材，只用代码画。
 * 目的：验证 bundler → Chrome → renderStill → PNG → SSIM 全链路。
 * 后续 18 镜型会逐步迁进来（见 docs/PROJECT.md）。
 */
export const Clip: React.FC<{ text?: string }> = ({ text = '这是第一张基线帧' }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#0c1014', justifyContent: 'center', alignItems: 'center' }}>
      <div
        style={{
          fontFamily: 'sans-serif',
          fontWeight: 900,
          fontSize: 96,
          color: '#ffffff',
          letterSpacing: 2,
          textAlign: 'center',
          padding: '0 80px',
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};
