/**
 * Chrome 可执行文件解析（跨平台，P5 换机）
 *
 * 之前所有渲染脚本都把路径写死成 `remotion/.browser/chrome-headless-shell-linux64/chrome-headless-shell`：
 * NAS（Linux）上刚好能用，搬到 Mac 后该目录不存在，于是
 *   - 判 `existsSync` 的脚本静默退回 Remotion 自管浏览器（能跑，但白下 170MB 才发现）；
 *   - 无条件传路径的脚本（still-server / render-still / render-pilot）直接抛
 *     「browserExecutable was specified as … but the path doesn't exist」，编辑器预览全黑。
 *
 * 现在统一成「按优先级找，找不到返回 null 让 Remotion 自己下载」：
 *   1. 环境变量 `MAICUT_CHROME` / `CHROME_PATH`（运维指定）
 *   2. Remotion 自管下载（`node_modules/.remotion/chrome-headless-shell/<平台-架构>/…`）
 *   3. 老部署手工放的位置（`remotion/.browser/…`，NAS 遗留，保留兼容）
 *   4. 系统已装 Chrome（macOS /Applications、Linux 常见路径）——版本不符时 Remotion 会提示
 */

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const EXE = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';

export type ChromeSource = 'env' | 'remotion' | 'legacy' | 'system';

export type ChromeInfo = {
  /** 可执行文件绝对路径；null 表示交给 Remotion 自动下载 */
  path: string | null;
  source: ChromeSource | 'none';
  /** doctor / 日志用的一句话说明 */
  detail: string;
};

/** Remotion 的 chrome-headless-shell 平台目录名（mac-arm64 / mac-x64 / linux64 / win64）。 */
export function chromePlatformDir(platform: string = process.platform, arch: string = process.arch): string {
  if (platform === 'darwin') return arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
  if (platform === 'win32') return 'win64';
  return 'linux64';
}

/** Remotion 把浏览器下到 `cwd` 最近 package.json 所在目录的 `node_modules/.remotion`；子进程 cwd 是仓库根。 */
export function remotionBrowserCandidates(root: string = ROOT, platform: string = process.platform, arch: string = process.arch): string[] {
  const dir = chromePlatformDir(platform, arch);
  const inner = join('chrome-headless-shell', dir, `chrome-headless-shell-${dir}`, EXE);
  return [
    join(root, 'node_modules/.remotion', inner),
    join(root, 'remotion/node_modules/.remotion', inner),
  ];
}

/** 老部署手工放置的位置（NAS 遗留）。 */
export function legacyBrowserCandidates(root: string = ROOT, platform: string = process.platform, arch: string = process.arch): string[] {
  const dir = chromePlatformDir(platform, arch);
  return [join(root, 'remotion/.browser', `chrome-headless-shell-${dir}`, EXE)];
}

/** 系统已装浏览器（故意放最后：版本可能和 Remotion 期望的不一致）。 */
export function systemBrowserCandidates(platform: string = process.platform): string[] {
  if (platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ];
  }
  if (platform === 'win32') {
    return [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    ];
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
}

/**
 * 解析浏览器可执行文件。
 * 返回 `path: null` 时调用方**不要**传 `browserExecutable`，Remotion 会自己下载并记进 `node_modules/.remotion`。
 */
export function resolveChrome(
  opts: { root?: string; env?: NodeJS.ProcessEnv; platform?: string; arch?: string } = {},
): ChromeInfo {
  const root = opts.root ?? ROOT;
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const arch = opts.arch ?? process.arch;

  const fromEnv = String(env.MAICUT_CHROME ?? env.CHROME_PATH ?? '').trim();
  if (fromEnv && existsSync(fromEnv)) {
    return { path: fromEnv, source: 'env', detail: `env → ${fromEnv}` };
  }
  for (const p of remotionBrowserCandidates(root, platform, arch)) {
    if (existsSync(p)) return { path: p, source: 'remotion', detail: p };
  }
  for (const p of legacyBrowserCandidates(root, platform, arch)) {
    if (existsSync(p)) return { path: p, source: 'legacy', detail: p };
  }
  for (const p of systemBrowserCandidates(platform)) {
    if (existsSync(p)) return { path: p, source: 'system', detail: p };
  }
  return {
    path: null,
    source: 'none',
    detail: `未安装（首次渲染由 Remotion 自动下载 → node_modules/.remotion/chrome-headless-shell/${chromePlatformDir(platform, arch)}/）`,
  };
}

/**
 * 直接塞进 Remotion 调用参数：找到就 `{ browserExecutable }`，找不到就 `{}`。
 * 这样所有脚本同一行、不会再把不存在的路径传给 Remotion。
 */
export function chromeArg(root: string = ROOT): { browserExecutable?: string } {
  const { path } = resolveChrome({ root });
  return path ? { browserExecutable: path } : {};
}

/** 给日志用的短摘要。 */
export function chromeSummary(root: string = ROOT): string {
  const info = resolveChrome({ root });
  return info.path ? `${info.source}:${info.path}` : 'none(auto-download)';
}
