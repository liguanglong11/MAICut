import { describe, expect, it } from 'vitest';
import { audioFilter, planAudioMix, type MixItem } from './audio-mix.js';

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

describe('原声裁剪', () => {
  it('trimIn 透传到混音计划', () => {
    const plan = planAudioMix([{ ...mk('a', 0, 60), trimInSec: 3.5 }], 30);
    expect(plan[0].trimInSec).toBeCloseTo(3.5);
  });

  it('缺省 trimIn = 0', () => {
    expect(planAudioMix([mk('a', 0, 30)], 30)[0].trimInSec).toBe(0);
  });
});

describe('音频裁剪 filter', () => {
  it('trimIn=0 也裁到本段时长，避免整段原声越界播放', () => {
    const f = audioFilter(planAudioMix([mk('a', 0, 60)], 30)[0]);
    expect(f).toContain('atrim=start=0.000:end=2.000');
    expect(f).toContain('adelay=0|0');
  });

  it('trimIn>0 从该秒起裁，淡入淡出相对裁剪段', () => {
    const p = planAudioMix([{ ...mk('a', 0, 60), trimInSec: 3.5 }], 30)[0];
    p.fadeInSec = 0.2;
    p.fadeOutSec = 0.3;
    const f = audioFilter(p);
    expect(f).toContain('atrim=start=3.500:end=5.500');
    expect(f).toContain('afade=t=in:st=0:d=0.200');
    expect(f).toContain('afade=t=out:st=1.700:d=0.300');
  });
});
