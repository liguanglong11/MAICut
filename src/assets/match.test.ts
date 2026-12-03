import { describe, expect, it } from 'vitest';
import { filterByMinDuration } from './match.js';
import type { CatalogItem } from './catalog.js';

const mk = (id: string, durationSec: number): CatalogItem => ({
  id, url: `http://x/${id}.mp4`, topics: [], description: '', durationSec,
  width: 1080, height: 1920, orientation: 'portrait',
});

describe('按时长过滤素材池', () => {
  it('只留够长的素材', () => {
    const items = [2, 3, 6, 7, 8, 9, 10, 11].map((d, i) => mk(`x${i}`, d));
    const pool = filterByMinDuration(items, 4.5);
    expect(pool.map((x) => x.durationSec)).toEqual([6, 7, 8, 9, 10, 11]);
  });

  it('池子太小退回全量', () => {
    const pool = filterByMinDuration([mk('a', 2), mk('b', 3), mk('c', 4)], 4.5);
    expect(pool).toHaveLength(3);
  });

  it('不要求时长时不过滤', () => {
    const items = [mk('a', 1), mk('b', 2)];
    expect(filterByMinDuration(items, 0)).toHaveLength(2);
  });
});
