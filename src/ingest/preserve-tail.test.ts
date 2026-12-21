import { describe, expect, it } from 'vitest';
import { buildVideoDocument } from './video.js';
import { preserveFullDuration } from './timeline-preserve.js';
import type { Word } from './types.js';

function words(text: string, start = 0) {
  return [...text].map((ch, i) => ({ w: ch, from: +(start + i * 0.2).toFixed(3), to: +(start + i * 0.2 + 0.15).toFixed(3) })) as Word[];
}
const base = { assetId: 'src_a', assetSrc: 'a.mp4', assetHash: 'h', voAssetId: 'vo_a', voSrc: 'a.wav', voHash: 'v', durationSec: 10, width: 1080, height: 1920 };

describe('E11 ingest fix candidate: preserve full source duration', () => {
  it('adds tail after last sentence, total frames = source duration', () => {
    const doc = buildVideoDocument(words('开头有话说。'), base);
    const fixed = preserveFullDuration(doc as any) as any;
    const end = fixed.items.reduce((m: number, i: any) => Math.max(m, i.from + i.durationInFrames), 0);
    expect(end).toBe(Math.round(10 * 30));
    expect(fixed.items.some((i: any) => i.id === 'tail' && i.from > 0)).toBe(true);
  });
  it('adds lead before first word and shifts existing items', () => {
    const doc = buildVideoDocument(words('晚点开始。', 1.2), base);
    const fixed = preserveFullDuration(doc as any) as any;
    expect(fixed.items.find((i: any) => i.id === 'lead')?.durationInFrames).toBe(Math.round(1.2 * 30));
    const cap = fixed.items.find((i: any) => i.type === 'caption');
    expect(cap.from).toBeGreaterThan(0);
    const end = fixed.items.reduce((m: number, i: any) => Math.max(m, i.from + i.durationInFrames), 0);
    expect(end).toBe(300);
  });
  it('does not change ASR boundaries or captions count', () => {
    const doc = buildVideoDocument(words('甲句。乙句。'), base);
    const fixed = preserveFullDuration(doc as any) as any;
    const caps = fixed.items.filter((i: any) => i.type === 'caption');
    expect(caps).toHaveLength(doc.items.filter((i: any) => i.type === 'caption').length);
  });
});
