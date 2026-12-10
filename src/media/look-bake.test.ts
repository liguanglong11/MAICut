import { describe, expect, it } from 'vitest';
import { lookFilter } from './look-bake.js';
describe('Look 烘焙 filter', () => {
  it('cinematic 映射曝光/对比/饱和+tint', () => {
    const f = lookFilter({ lut: 'cinematic', exposure: -0.08, contrast: 1.1, saturation: 0.88 })!;
    expect(f).toContain('eq=brightness=');
    expect(f).toContain('contrast=1.100');
    expect(f).toContain('saturation=0.880');
    expect(f).toContain('colorbalance=');
  });
  it('无 Look 不烘焙', () => expect(lookFilter({})).toBeNull());
});
