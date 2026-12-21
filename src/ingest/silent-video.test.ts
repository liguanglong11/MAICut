import { describe, expect, it } from 'vitest';
import { buildSilentVideoDocument } from './silent-video.js';
import { validateDocument } from '../schema/document.js';

describe('E13 silent video document candidate', () => {
  it('creates a valid full-duration single broll shot with no captions', () => {
    const d = buildSilentVideoDocument({ assetId: 'a1', assetSrc: 'x.mp4', assetHash: 'h'.repeat(8), durationSec: 6, width: 1920, height: 1080, fps: 24 });
    expect(() => validateDocument(d)).not.toThrow();
    expect(d.items).toHaveLength(1);
    expect((d.items[0] as any).kind).toBe('broll');
    expect((d.items[0] as any).durationInFrames).toBe(144);
    expect(d.items.filter((i: any) => i.type === 'caption').length).toBe(0);
  });
});
