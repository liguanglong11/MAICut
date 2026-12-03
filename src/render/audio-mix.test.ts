import { describe, expect, it } from 'vitest';
import { planAudioMix, type MixItem } from './audio-mix.js';

const mk = (id: string, from: number, dur: number, track = 't_voice'): MixItem => ({ id, track, from, durationInFrames: dur, src: `${id}.wav` });

describe('音频交叉淡变', () => {
  it('重叠区两端自动淡入/淡出', () => {
    const plan = planAudioMix([mk('a', 0, 60), mk('b', 48, 60)], 30);
    const a = plan.find((p) => p.id === 'a')!;
    const b = plan.find((p) => p.id === 'b')!;
    expect(a.fadeOutSec).toBeCloseTo(12 / 30);
    expect(b.fadeInSec).toBeCloseTo(12 / 30);
    expect(a.fadeInSec).toBe(0);
    expect(b.fadeOutSec).toBe(0);
  });

  it('不重叠就没有淡变', () => {
    const plan = planAudioMix([mk('a', 0, 30), mk('b', 30, 30)], 30);
    expect(plan.every((p) => p.fadeInSec === 0 && p.fadeOutSec === 0)).toBe(true);
  });

  it('不同轨互不影响', () => {
    const plan = planAudioMix([mk('a', 0, 60, 't_voice'), mk('b', 10, 60, 't_music')], 30);
    expect(plan.every((p) => p.fadeInSec === 0 && p.fadeOutSec === 0)).toBe(true);
  });

  it('起点/时长按秒换算', () => {
    const plan = planAudioMix([mk('a', 45, 90)], 30);
    expect(plan[0].startSec).toBeCloseTo(1.5);
    expect(plan[0].durSec).toBeCloseTo(3);
  });
});
