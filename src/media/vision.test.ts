import { describe, expect, it } from 'vitest';
import { pickSpeaker } from './vision.js';

describe('视觉说话人选择', () => {
  it('选嘴部动作最大的机位', () => {
    const r = pickSpeaker([
      { id: 'a', activity: 0.01, detected: 6 },
      { id: 'b', activity: 0.08, detected: 6 },
      { id: 'c', activity: 0.03, detected: 5 },
    ]);
    expect(r?.id).toBe('b');
  });

  it('检测样本不足的机位不参与', () => {
    const r = pickSpeaker([
      { id: 'a', activity: 0.9, detected: 1 },
      { id: 'b', activity: 0.02, detected: 4 },
    ]);
    expect(r?.id).toBe('b');
  });

  it('全部不足返回 null', () => {
    expect(pickSpeaker([{ id: 'a', activity: 0.5, detected: 0 }])).toBeNull();
  });
});
