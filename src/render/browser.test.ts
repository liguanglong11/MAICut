import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  chromeArg,
  chromePlatformDir,
  legacyBrowserCandidates,
  remotionBrowserCandidates,
  resolveChrome,
} from './browser.js';

/** 造一个假的仓库根，并按相对路径放一个假浏览器（只需存在即可）。 */
function fakeRoot(files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'maicut-chrome-'));
  for (const rel of files) {
    const abs = join(root, rel);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, '');
  }
  return root;
}

describe('浏览器平台目录', () => {
  it('macOS 按架构分 arm64/x64', () => {
    expect(chromePlatformDir('darwin', 'arm64')).toBe('mac-arm64');
    expect(chromePlatformDir('darwin', 'x64')).toBe('mac-x64');
  });
  it('Linux / Windows', () => {
    expect(chromePlatformDir('linux', 'x64')).toBe('linux64');
    expect(chromePlatformDir('linux', 'arm64')).toBe('linux64');
    expect(chromePlatformDir('win32', 'x64')).toBe('win64');
  });
});

describe('解析 Chrome 可执行文件', () => {
  it('仓库里都没有 → null，交给 Remotion 自动下载', () => {
    const root = mkdtempSync(join(tmpdir(), 'maicut-none-'));
    const info = resolveChrome({ root, env: {}, platform: 'linux' });
    expect(info.path).toBeNull();
    expect(info.source).toBe('none');
    expect(info.detail).toContain('自动下载');
  });

  it('Remotion 自管下载位置优先于老部署目录', () => {
    const rel = remotionBrowserCandidates('/R', 'linux', 'x64').find((p) => p.includes('node_modules/.remotion/'))!;
    const root = fakeRoot([rel.slice('/R/'.length), legacyBrowserCandidates('/R', 'linux', 'x64')[0].slice('/R/'.length)]);
    const info = resolveChrome({ root, env: {}, platform: 'linux', arch: 'x64' });
    expect(info.source).toBe('remotion');
    expect(info.path).toContain('.remotion');
  });

  it('老部署 remotion/.browser 仍可用（NAS 兼容）', () => {
    const rel = legacyBrowserCandidates('/R', 'linux', 'x64')[0].slice('/R/'.length);
    expect(rel).toContain('chrome-headless-shell-linux64');
    const root = fakeRoot([rel]);
    const info = resolveChrome({ root, env: {}, platform: 'linux', arch: 'x64' });
    expect(info.source).toBe('legacy');
    expect(info.path).toContain('.browser');
  });

  it('macOS arm64 找 mac-arm64 目录（不再死认 linux64）', () => {
    const rel = remotionBrowserCandidates('/R', 'darwin', 'arm64')[0].slice('/R/'.length);
    expect(rel).toContain('chrome-headless-shell-mac-arm64');
    const root = fakeRoot([rel]);
    const info = resolveChrome({ root, env: {}, platform: 'darwin', arch: 'arm64' });
    expect(info.source).toBe('remotion');
  });

  it('环境变量优先级最高', () => {
    const root = fakeRoot([]);
    const envRoot = mkdtempSync(join(tmpdir(), 'maicut-env-'));
    const envPath = join(envRoot, 'chrome-headless-shell');
    writeFileSync(envPath, '');
    const info = resolveChrome({ root, env: { CHROME_PATH: envPath }, platform: 'linux' });
    expect(info.path).toBe(envPath);
    expect(info.source).toBe('env');
  });

  it('环境变量指向不存在的文件时忽略', () => {
    const root = mkdtempSync(join(tmpdir(), 'maicut-bad-'));
    const info = resolveChrome({ root, env: { MAICUT_CHROME: '/nope/chrome' }, platform: 'linux' });
    expect(info.source).toBe('none');
  });

  it('chromeArg 找不到时返回空对象（不会传错路径给 Remotion）', () => {
    const root = mkdtempSync(join(tmpdir(), 'maicut-arg-'));
    expect(chromeArg(root)).toEqual({});
  });
});
