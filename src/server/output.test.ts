import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultOutputDir, publishRender } from './output.js';

describe('出片归档目录', () => {
  it('有 NAS 挂载时仍走 NAS 目录（Linux 部署不变）', () => {
    expect(defaultOutputDir({ hasNasMount: true, platform: 'linux', home: '/Users/x', root: '/R' })).toBe('/host/剪辑素材/生成视频素材');
    expect(defaultOutputDir({ hasNasMount: true, platform: 'darwin', home: '/Users/x', root: '/R' })).toBe('/host/剪辑素材/生成视频素材');
  });

  it('macOS 无 NAS → 本机影片目录（不再写 /host 抛 EACCES）', () => {
    expect(defaultOutputDir({ hasNasMount: false, platform: 'darwin', home: '/Users/x', root: '/R' })).toBe('/Users/x/Movies/MAICUT导出');
  });

  it('其他平台无 NAS → build/export', () => {
    expect(defaultOutputDir({ hasNasMount: false, platform: 'linux', home: '/home/x', root: '/R' })).toBe('/R/build/export');
  });


  it('publishRender 遇到同名文件自动换名，绝不覆盖', () => {
    const dir = mkdtempSync(join(tmpdir(), 'maicut-output-test-'));
    try {
      const src = join(dir, 'src.mp4');
      writeFileSync(src, 'SRC-BYTES');
      const opts = { doc: { project: { title: 'T' } }, jobId: 'job_1', dir };
      const p1 = publishRender(src, opts);
      expect(p1).toBeTruthy();
      expect(readFileSync(p1!, 'utf8')).toBe('SRC-BYTES');
      const p2 = publishRender(src, opts);
      expect(p2).toBeTruthy();
      expect(p2).not.toBe(p1);
      expect(readFileSync(p1!, 'utf8')).toBe('SRC-BYTES');
      expect(readFileSync(p2!, 'utf8')).toBe('SRC-BYTES');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
