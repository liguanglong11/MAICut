import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Card2 } from './vendor/cards2';
import { Bigword } from './renderItem';

/** 视觉试点：原包 cards2 的 big_dark，与当前 Bigword 同文案对比。 */
export const PILOT_SHOT: any = {
  id: 'pilot',
  type: 'composite',
  kind: 'bigword',
  from: 0,
  durationInFrames: 90,
  card: {
    layout: 'big_dark',
    kicker: '创业孵化器',
    title: '3 个要点',
    value: '3',
    sub: '一句话一镜 · 先看结构，再改画面',
  },
  narration: '今天讲三个要点',
};

export const PilotSource: React.FC<{ shot?: any; accent?: string }> = ({ shot = PILOT_SHOT, accent = '#3DFF7C' }) => (
  <AbsoluteFill style={{ background: '#050807' }}>
    <Card2 shot={shot} fps={30} accent={accent} />
  </AbsoluteFill>
);

export const PilotCurrent: React.FC = () => (
  <AbsoluteFill style={{ background: '#050807' }}>
    <Bigword params={{ lines: [{ text: '3 个要点' }] }} accent="#3DFF7C" />
  </AbsoluteFill>
);
