import { describe, expect, it } from 'vitest';
import { defaultOutputDir } from './output.js';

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
});
