import { describe, expect, it } from 'vitest';
import { buildVideoDocument } from '../ingest/video.js';
import { validateDocument } from '../schema/document.js';
import { filterCss, hasLook, maskStyle, resolveLook } from './look.js';

const doc = (): any => buildVideoDocument(
  [{ w: '甲', from: 0, to: 1 }, { w: '乙', from: 2, to: 3 }],
  {
    assetId: 'src_x', assetSrc: 'assets/upload/x.mp4', assetHash: 'x1234567',
    voAssetId: 'vo_x', voSrc: 'assets/vo/x.wav', voHash: 'v1234567',
    durationSec: 5, width: 1080, height: 1920,
  },
);

describe('P7 Look', () => {
  it('project.look 只给素材类镜型；item.filter 优先', () => {
    const d = doc();
    d.project.look = { exposure: 0.5, contrast: 1.1, saturation: 1.2 };
    expect(resolveLook(d, d.items[0])).toMatchObject({ exposure: 0.5 });
    const card: any = { type: 'composite', kind: 'bigword' };
    expect(resolveLook(d, card)).toBeNull();
    card.filter = { exposure: -1, contrast: 1, saturation: 1 };
    expect(resolveLook(d, card)).toMatchObject({ exposure: -1 });
  });

  it('曝光转 CSS brightness(2^EV)，并组合对比/饱和', () => {
    expect(filterCss({ exposure: 1, contrast: 1, saturation: 1 })).toBe('brightness(2.000)');
    expect(filterCss({ lut: 'cinematic', exposure: 0, contrast: 1, saturation: 1 })).toContain('sepia');
    const f = filterCss({ exposure: 0, contrast: 1.2, saturation: 0.8 });
    expect(f).toBe('contrast(1.200) saturate(0.800)');
    expect(hasLook({ exposure: 0, contrast: 1, saturation: 1 })).toBe(false);
  });

  it('蒙版硬边用 clip-path，羽化/反转用 mask-image', () => {
    const rect = maskStyle({ shape: 'rect', x: 0.1, y: 0.2, w: 0.5, h: 0.6, featherPct: 0, invert: false } as any);
    expect(rect.clipPath).toContain('inset(20%');
    const ell = maskStyle({ shape: 'ellipse', x: 0.1, y: 0.1, w: 0.8, h: 0.8, featherPct: 0, invert: false } as any);
    expect(ell.clipPath).toContain('ellipse(40%');
    const soft = maskStyle({ shape: 'ellipse', x: 0.1, y: 0.1, w: 0.8, h: 0.8, featherPct: 0.2, invert: false } as any);
    expect(String(soft.maskImage)).toContain('radial-gradient');
    const inv = maskStyle({ shape: 'rect', x: 0, y: 0, w: 0.5, h: 0.5, featherPct: 0, invert: true } as any);
    expect(inv.maskComposite).toBe('intersect');
    expect(inv.maskImage).toContain('linear-gradient');
    const invEll = maskStyle({ shape: 'ellipse', x: 0.2, y: 0.2, w: 0.6, h: 0.6, featherPct: 0, invert: true } as any);
    expect(String(invEll.maskImage)).toContain('transparent 100%');
  });

  it('schema 接受 look/filter/mask 并填默认值', () => {
    const d = doc();
    d.project.look = { exposure: 0.3 };
    d.items[0].filter = { saturation: 1.2 };
    d.items[0].mask = { shape: 'ellipse', x: 0.1, y: 0.1, w: 0.8, h: 0.8, featherPct: 0.1 };
    const v = validateDocument(d);
    expect(v.project.look).toMatchObject({ exposure: 0.3, contrast: 1, saturation: 1 });
    expect((v.items[0] as any).filter).toMatchObject({ saturation: 1.2, exposure: 0 });
    expect((v.items[0] as any).mask).toMatchObject({ shape: 'ellipse', invert: false });
  });

  it('越界值被 schema 拒绝', () => {
    const d = doc();
    d.project.look = { exposure: 9 };
    expect(() => validateDocument(d)).toThrow(/look|exposure|number/i);
  });
});
