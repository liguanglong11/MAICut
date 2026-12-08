import { describe, expect, it } from 'vitest';
import { parseSilenceLog, summarizeSilence } from './silence.js';

describe('气口检测', () => {
  it('解析 silence_start/end', () => {
    const log = `[silencedetect @ 0x1] silence_start: 15.468231
[silencedetect @ 0x1] silence_end: 15.693175 | silence_duration: 0.224943
[silencedetect @ 0x1] silence_start: 36.198685
[silencedetect @ 0x1] silence_end: 36.879478 | silence_duration: 0.680794`;
    const r = parseSilenceLog(log);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ start: 15.468, end: 15.693, duration: 0.225 });
    expect(summarizeSilence(r).longest).toBeCloseTo(0.681, 2);
  });
  it('不完整区间忽略', () => {
    expect(parseSilenceLog('silence_start: 2.0')).toEqual([]);
  });
});
