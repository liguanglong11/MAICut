import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

/** 项目级 HUD：四角品牌/作者/TC/tag + 顶部进度。只在 Film 合成层启用，ShotClip 保持无 HUD。 */
export const Hud: React.FC<{ hud?: any; totalSec?: number; accent?: string }> = ({ hud, totalSec = 0, accent = '#3DFF7C' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!hud || hud.on === false) return null;
  const h = hud;
  const sec = f / fps;
  const p2 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
  const tc = `TC 00:${p2(sec / 60)}:${p2(sec % 60)}:${p2(f % fps)}`;
  const base: React.CSSProperties = {
    position: 'absolute', zIndex: 60, pointerEvents: 'none',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    color: '#fff', mixBlendMode: 'difference' as any,
  };
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={{ ...base, left: '4.2%', top: '3.4%' }}>
        <div style={{ fontSize: 15, letterSpacing: 2.4, color: 'rgba(255,255,255,.62)', fontWeight: 600 }}>{h.brand || 'MAICut'}</div>
        {h.chapter ? <div style={{ fontSize: 18, marginTop: 6 }}>// {h.chapter}</div> : null}
      </div>
      <div style={{ ...base, right: '4.2%', top: '3.4%', textAlign: 'right' }}>
        <div style={{ fontSize: 17 }}>{h.author || ''}</div>
        <div style={{ fontSize: 12, letterSpacing: 2.6, color: 'rgba(255,255,255,.5)', marginTop: 2 }}>MOTION</div>
      </div>
      <div style={{ ...base, left: '4.2%', bottom: '3.0%', fontSize: 15, letterSpacing: 1.6, color: 'rgba(255,255,255,.55)' }}>{tc}</div>
      {h.tag ? <div style={{ ...base, right: '4.2%', bottom: '3.0%', fontSize: 14, letterSpacing: 1.5, color: 'rgba(255,255,255,.55)' }}>{h.tag}</div> : null}
      {h.progress !== false && totalSec > 0 ? (
        <div style={{ position: 'absolute', left: 0, top: 0, height: 2, width: `${Math.min(100, (sec / totalSec) * 100)}%`, background: accent, zIndex: 61 }} />
      ) : null}
    </AbsoluteFill>
  );
};
