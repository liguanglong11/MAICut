import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadCatalog } from './catalog.js';

describe('素材目录离线回退（Mac：8899 没开）', () => {
  it('HTTP 清单拿不到时读本地 materials/<batch>/manifest.json，并给出 localPath', async () => {
    const root = mkdtempSync(join(tmpdir(), 'maicut-catalog-'));
    mkdirSync(join(root, 'broll_cloud_batch01/video'), { recursive: true });
    writeFileSync(join(root, 'broll_cloud_batch01/video/x.mp4'), Buffer.from('v'));
    writeFileSync(
      join(root, 'broll_cloud_batch01/manifest.json'),
      JSON.stringify({
        items: [{ id: 'x', filename: 'x.mp4', path: 'broll_cloud_batch01/video/x.mp4', duration: 5, width: 1080, height: 1920, topics: ['t'], description: 'd' }],
      }),
    );
    const prev = process.env.MAICUT_NAS_BROLL_ROOT;
    process.env.MAICUT_NAS_BROLL_ROOT = root;
    try {
      const cat = await loadCatalog('http://127.0.0.1:1');
      expect(cat.items.length).toBe(1);
      expect(cat.items[0].id).toBe('x');
      expect(cat.items[0].localPath).toBe(join(root, 'broll_cloud_batch01/video/x.mp4'));
      expect(cat.items[0].durationSec).toBe(5);
    } finally {
      if (prev === undefined) delete process.env.MAICUT_NAS_BROLL_ROOT;
      else process.env.MAICUT_NAS_BROLL_ROOT = prev;
    }
  });

  it('既没 HTTP 也没本地清单 → 空目录，不抛错', async () => {
    const prev = process.env.MAICUT_NAS_BROLL_ROOT;
    process.env.MAICUT_NAS_BROLL_ROOT = mkdtempSync(join(tmpdir(), 'maicut-empty-'));
    try {
      const cat = await loadCatalog('http://127.0.0.1:1');
      expect(cat.items).toEqual([]);
    } finally {
      if (prev === undefined) delete process.env.MAICUT_NAS_BROLL_ROOT;
      else process.env.MAICUT_NAS_BROLL_ROOT = prev;
    }
  });
});
