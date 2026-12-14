import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureBgmFile, musicDir } from './bgm.js';

describe('配乐本地库回退（Mac：8899 没开）', () => {
  it('本地 music 目录有同名文件 → 不 fetch 也能入库', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'maicut-music-'));
    const data = mkdtempSync(join(tmpdir(), 'maicut-music-data-'));
    writeFileSync(join(dir, 'abc.mp3'), Buffer.from('fake-mp3-bytes'));
    const prevDir = process.env.MAICUT_MUSIC_DIR;
    const prevData = process.env.MAICUT_DATA;
    process.env.MAICUT_MUSIC_DIR = dir;
    process.env.MAICUT_DATA = data;
    try {
      expect(musicDir()).toBe(dir);
      const r = await ensureBgmFile({ id: 'm1', title: 'x', url: 'http://127.0.0.1:1/coverr-music-20261109/abc.mp3', durationSec: 12 });
      expect(r.src).toMatch(/^assets\/bgm\/.+\.mp3$/);
      expect(r.durationSec).toBe(12); // ffprobe 认不出假 mp3 → 用清单时长
      expect(musicDir()).toBe(dir);
    } finally {
      if (prevDir === undefined) delete process.env.MAICUT_MUSIC_DIR; else process.env.MAICUT_MUSIC_DIR = prevDir;
      if (prevData === undefined) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prevData;
    }
  });

  it('本地没有且 8899 不通 → 错误信息里带清楚原因（不是裸 fetch failed）', async () => {
    const prev = process.env.MAICUT_MUSIC_DIR;
    process.env.MAICUT_MUSIC_DIR = mkdtempSync(join(tmpdir(), 'maicut-music-empty-'));
    try {
      await expect(ensureBgmFile({ id: 'm1', title: 'x', url: 'http://127.0.0.1:1/x/none.mp3', durationSec: 12 })).rejects.toThrow(/配乐文件取不到/);
    } finally {
      if (prev === undefined) delete process.env.MAICUT_MUSIC_DIR; else process.env.MAICUT_MUSIC_DIR = prev;
    }
  });
});
