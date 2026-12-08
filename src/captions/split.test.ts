import { describe, expect, it } from 'vitest';
import { cleanCaptionText, normalizeCaptionDoc, splitCaptionText } from './split.js';

describe('字幕单行化', () => {
  it('去掉逗号句号，每行不超过 12 字', () => {
    const lines = splitCaptionText('我们在大连西郊，做创业孵化器。', 12);
    expect(lines.join('')).toBe('我们在大连西郊做创业孵化器');
    expect(lines.every((x) => [...x].length <= 12)).toBe(true);
    expect(lines.some((x) => /[，。]/.test(x))).toBe(false);
  });

  it('长句按语义连接词切开', () => {
    const lines = splitCaptionText('但是我们现在做的是创业孵化器所以需要更多资源', 12);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((x) => [...x].length <= 12)).toBe(true);
  });

  it('去标点但保留文字', () => {
    expect(cleanCaptionText('你好，世界。')).toBe('你好世界');
  });

  it('cue 时间轴连续，文本无标点', () => {
    const d: any = { items: [{ id: 'c', type: 'caption', cues: [{ from: 0, to: 3, text: '第一句，这里写得比较长需要切成两行。' }] }] };
    const r = normalizeCaptionDoc(d);
    const cues = r.doc.items[0].cues;
    expect(cues.length).toBeGreaterThan(1);
    expect(cues.at(-1).to).toBeCloseTo(3, 2);
    expect(cues.every((c: any) => !/[，。]/.test(c.text))).toBe(true);
  });

  it('不把“沙漠”这类词拆成两行', () => {
    const lines = splitCaptionText('我们在大连西郊的一片沙漠绿洲里造一个创业孵化器', 12);
    expect(lines.some((x) => x.endsWith('沙'))).toBe(false);
    expect(lines.some((x, i) => x.endsWith('沙') && lines[i + 1]?.startsWith('漠'))).toBe(false);
    expect(lines.join('')).toContain('沙漠');
    expect(lines.join('')).toContain('创业孵化器');
  });
});
