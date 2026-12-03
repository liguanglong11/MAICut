import { describe, expect, it } from 'vitest';
import { expandText } from './synonyms.js';
import { matchAsset } from './match.js';
import type { CatalogItem } from './catalog.js';

const item = (id: string, topics: string[]): CatalogItem => ({
  id, url: `http://x/${id}.mp4`, topics, description: '', durationSec: 8,
  width: 1080, height: 1920, orientation: 'portrait',
});

describe('素材同义词', () => {
  it('成本 → 办公/键盘/数据', () => {
    const r = expandText('成本结构怎么拆');
    expect(r.topics).toContain('办公');
    expect(r.topics).toContain('键盘');
  });

  it('门店 → 咖啡馆/购物/顾客', () => {
    const r = expandText('门店客流下滑');
    expect(r.topics).toContain('咖啡馆');
    expect(r.topics).toContain('购物');
  });

  it('同义词命中会给分', () => {
    const r = matchAsset({ text: '门店客流下滑' }, [item('a', ['咖啡馆', '购物'])]);
    expect(r?.score).toBeGreaterThan(0);
    expect(r?.reasons.some((x) => x.startsWith('syn:'))).toBe(true);
  });

  it('原文直接命中 topic 仍优先标记 topic', () => {
    const r = matchAsset({ text: '办公' }, [item('a', ['办公'])]);
    expect(r?.reasons).toContain('topic:办公');
  });
});
