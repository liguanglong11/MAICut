import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * 入场转场（不重叠版）
 *
 * schema 里的 transitionIn 描述「这一镜开头怎么进场」：
 *   fade / slide* / wipe* / zoom* / flip / circleWipe / iris / clockWipe / glitch / pixelize
 * 只作用于本镜前 dur 秒，不改变时间轴长度，因此音画仍同步。
 * 真·交叉转场（A 尾与 B 头重叠）需要改拼装与音频时间轴，暂不做。
 */
export const ShotTransition: React.FC<{ item: any; children: React.ReactNode }> = ({ item, children }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = item?.transitionIn;
  const type = t?.type ?? 'none';
  if (!t || type === 'none') return <>{children}</>;

  const durFrames = Math.max(1, Math.round((t.dur ?? 0.4) * fps));
  const p = Math.min(1, Math.max(0, frame / durFrames));
  const e = 1 - Math.pow(1 - p, 3);
  const S = Math.min(width, height);

  const style: React.CSSProperties = {};
  const wrap: React.CSSProperties = {};

  switch (type) {
    case 'fade':
      style.opacity = e;
      break;
    case 'slideUp':
      style.transform = `translateY(${(1 - e) * 0.12 * height}px)`;
      style.opacity = e;
      break;
    case 'slideDown':
      style.transform = `translateY(${-(1 - e) * 0.12 * height}px)`;
      style.opacity = e;
      break;
    case 'slideLeft':
      style.transform = `translateX(${(1 - e) * 0.14 * width}px)`;
      style.opacity = e;
      break;
    case 'slideRight':
      style.transform = `translateX(${-(1 - e) * 0.14 * width}px)`;
      style.opacity = e;
      break;
    case 'wipeLeft':
      style.clipPath = `inset(0 ${(1 - e) * 100}% 0 0)`;
      break;
    case 'wipeRight':
      style.clipPath = `inset(0 0 0 ${(1 - e) * 100}%)`;
      break;
    case 'wipeUp':
      style.clipPath = `inset(0 0 ${(1 - e) * 100}% 0)`;
      break;
    case 'wipeDown':
      style.clipPath = `inset(${(1 - e) * 100}% 0 0 0)`;
      break;
    case 'circleWipe':
    case 'iris':
    case 'clockWipe':
      style.clipPath = `circle(${e * 75}% at 50% 50%)`;
      break;
    case 'zoomIn':
      style.transform = `scale(${1.15 - 0.15 * e})`;
      style.opacity = e;
      break;
    case 'zoomOut':
      style.transform = `scale(${0.88 + 0.12 * e})`;
      style.opacity = e;
      break;
    case 'zoomBlur':
      style.transform = `scale(${1.12 - 0.12 * e})`;
      style.opacity = e;
      style.filter = `blur(${(1 - e) * 10}px)`;
      break;
    case 'flip':
      style.transform = `perspective(1200px) rotateY(${(1 - e) * 90}deg)`;
      style.opacity = e;
      break;
    case 'glitch':
      style.transform = `translateX(${Math.sin(p * 40) * (1 - p) * 12}px)`;
      style.opacity = 0.3 + 0.7 * e;
      break;
    case 'pixelize':
      style.opacity = e;
      style.filter = `blur(${(1 - e) * 6}px)`;
      break;
    case 'pinwheel':
      style.transform = `rotate(${(1 - e) * 90}deg) scale(${0.55 + 0.45 * e})`;
      style.opacity = e;
      break;
    case 'burn':
      style.opacity = 0.25 + 0.75 * e;
      style.filter = `brightness(${0.35 + 0.65 * e}) contrast(${1.4 - 0.4 * e})`;
      break;
    case 'ripple':
      style.transform = `scale(${1.06 - 0.06 * e + 0.03 * Math.sin(p * Math.PI * 4)})`;
      style.opacity = e;
      style.filter = `blur(${(1 - e) * 4}px)`;
      break;
    case 'bookFlip':
      style.transform = `perspective(1200px) rotateY(${(1 - e) * -90}deg)`;
      style.transformOrigin = 'left center';
      style.opacity = e;
      break;
    case 'crossWarp':
      style.transform = `scale(${1.12 - 0.12 * e}) rotate(${(1 - e) * -4}deg)`;
      style.opacity = e;
      break;
    case 'swap':
      style.transform = `translateX(${(1 - e) * 0.16 * width}px)`;
      style.opacity = e;
      break;
    default:
      style.opacity = e;
  }

  return (
    <AbsoluteFill style={wrap}>
      <AbsoluteFill style={style}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
