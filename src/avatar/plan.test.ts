import { describe, expect, it } from 'vitest';
import { planAvatarLipSync } from './plan.js';

const doc = (): any => ({
  version: '1.0', source: { type: 'avatar' },
  project: {
    aspect: '9:16', width: 1080, height: 1920, fps: 30,
    avatar: { assetId: 'av_src', consentId: 'c1', provider: 'videoretalk', policy: { mode: 'head-tail', maxLipSyncSec: 12, headCount: 1, tailCount: 1 } },
  },
  tracks: [{ id: 't_video', type: 'video', z: 10 }, { id: 't_voice', type: 'audio', z: 0 }],
  assets: { av_src: { id: 'av_src', hash: 'av123456', type: 'video', durationSec: 30, url: 'assets/video/x.mp4' } },
  items: Array.from({ length: 4 }, (_, i) => [
    { id: `s${i + 1}`, type: 'composite', track: 't_video', from: i * 150, durationInFrames: 150, kind: 'talking', params: { src: 'assets/video/x.mp4' } },
    { id: `a${i + 1}`, type: 'audio', track: 't_voice', from: i * 150, durationInFrames: 150, assetId: 'vo', src: 'assets/vo/v.wav', trimIn: i * 5 },
  ]).flat(),
});

describe('P10 选择性口型规划', () => {
  it('片头/片尾各 1 句，中间不动；返回预估', () => {
    const r = planAvatarLipSync(doc());
    expect(r.plan.filter((x) => x.selected).map((x) => x.shotId)).toEqual(['s1', 's4']);
    expect(r.totalSec).toBe(10);
    expect(r.estimateCostUsd).toBeGreaterThan(0);
    const s2 = r.doc.items.find((i: any) => i.id === 's2') as any;
    expect(s2.params.lipSync).toBe(false);
    const s1 = r.doc.items.find((i: any) => i.id === 's1') as any;
    expect(s1.params).toMatchObject({ lipSync: true, avatarAssetId: 'av_src' });
  });

  it('超过总时长上限时跳过后续镜头并警告', () => {
    const d = doc();
    d.project.avatar.policy.maxLipSyncSec = 7;
    const r = planAvatarLipSync(d);
    expect(r.plan.filter((x) => x.selected).map((x) => x.shotId)).toEqual(['s1']);
    expect(r.warnings.some((w) => w.includes('上限'))).toBe(true);
  });

  it('指定镜头模式', () => {
    const d = doc();
    d.project.avatar.policy = { mode: 'shots', maxLipSyncSec: 20, headCount: 1, tailCount: 1, shotIds: ['s2', 's3'] };
    const r = planAvatarLipSync(d);
    expect(r.plan.filter((x) => x.selected).map((x) => x.shotId)).toEqual(['s2', 's3']);
  });

  it('未配置数字人报错', () => {
    const d = doc();
    delete d.project.avatar;
    expect(() => planAvatarLipSync(d)).toThrow(/未配置数字人/);
  });
});

it('短于 2s 的镜头跳过并提示', () => {
  const d = doc();
  d.items = d.items.map((i: any) => i.id === 's4' ? { ...i, durationInFrames: 30 } : i);
  const r = planAvatarLipSync(d);
  expect(r.plan.find((x) => x.shotId === 's4')?.selected).toBe(false);
  expect(r.warnings.some((w) => w.includes('<2s'))).toBe(true);
});
