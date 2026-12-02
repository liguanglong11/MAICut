import { describe, expect, it } from 'vitest';
import { cosine, itemText, semanticMatch, type EmbeddingCache } from './semantic.js';
import type { CatalogItem } from './catalog.js';

const mkItem = (id: string, topics: string[], orientation: 'portrait' | 'landscape' = 'portrait'): CatalogItem => ({
  id,
  url: `http://x/${id}.mp4`,
  topics,
  description: topics.join('、'),
  durationSec: 8,
  width: orientation === 'portrait' ? 1080 : 1920,
  height: orientation === 'portrait' ? 1920 : 1080,
  orientation,
});

const items = [mkItem('a', ['办公', '键盘']), mkItem('b', ['海边', '沙滩']), mkItem('c', ['孩子', '散步'])];

describe('语义匹配', () => {
  it('cosine：同向量为 1，正交为 0', () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it('itemText 拼接 topics/描述/场景', () => {
    expect(itemText(items[0])).toContain('办公');
  });

  it('选 cos 最高的一条', () => {
    const cache: EmbeddingCache = {
      model: 'x',
      dim: 2,
      builtAt: '',
      items: { a: [1, 0], b: [0, 1], c: [0.1, 0.9] },
    };
    const hit = semanticMatch([1, 0], items, cache, { minCos: 0.3 });
    expect(hit?.item.id).toBe('a');
    expect(hit!.cos).toBeCloseTo(1);
  });

  it('低于阈值返回 null（交给角色兜底）', () => {
    const cache: EmbeddingCache = {
      model: 'x',
      dim: 2,
      builtAt: '',
      items: { a: [1, 0], b: [0.2, 0.9], c: [0, 1] },
    };
    // query 与所有素材的 cos 都 < 0.95（0.5 / 0.866 / 0.8）
    const hit = semanticMatch([0.5, 0.866], items, cache, { minCos: 0.99 });
    expect(hit).toBeNull();
  });

  it('用过的素材被降权', () => {
    const cache: EmbeddingCache = {
      model: 'x',
      dim: 2,
      builtAt: '',
      items: { a: [1, 0], b: [0.99, 0.14], c: [0, 1] },
    };
    const hit = semanticMatch([1, 0], items, cache, { usedIds: new Set(['a']), minCos: 0.3 });
    expect(hit?.item.id).toBe('b');
  });
});
