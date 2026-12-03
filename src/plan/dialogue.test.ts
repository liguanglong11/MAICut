import { describe, expect, it } from 'vitest';
import { detectSpeakers, speakerStats } from './dialogue.js';

describe('说话人识别（剧本级）', () => {
  it('引号内容是对话方', () => {
    const sp = detectSpeakers(['大家好。', '「这台多少钱？」', '这是新款。', '「便宜点吧。」']);
    expect(sp).toEqual(['A', 'B', 'A', 'B']);
  });

  it('他说/我问 线索', () => {
    const sp = detectSpeakers(['我问老板。', '他说三百。', '好的。']);
    expect(sp).toEqual(['A', 'B', 'A']);
  });

  it('纯旁白全 A', () => {
    expect(detectSpeakers(['第一句。', '第二句。'])).toEqual(['A', 'A']);
  });

  it('统计', () => {
    expect(speakerStats(['A', 'B', 'B'])).toEqual({ A: 1, B: 2 });
  });
});
