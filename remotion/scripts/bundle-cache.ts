/**
 * 复用 Remotion bundle
 *
 * 每次渲染都重新 bundle 要 3–5 秒。用「渲染器源码 + 配置」的 hash 做 BUILD_ID，
 * 源码没变就复用上次的 .bundle。
 */
import { bundle } from '@remotion/bundler';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');

function collect(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === '.bundle' || name === '.browser' || name === 'node_modules') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) collect(p, out);
    else if (/\.(tsx?|json|css)$/.test(name)) out.push(p);
  }
  return out;
}

export function buildId(): string {
  const h = createHash('sha1');
  const files = [
    ...collect(join(ROOT, 'remotion/src')),
    join(ROOT, 'remotion/package.json'),
    join(ROOT, 'remotion/tsconfig.json'),
  ].filter((f) => existsSync(f));
  for (const f of files) {
    h.update(f.replace(ROOT, ''));
    h.update(readFileSync(f));
  }
  return h.digest('hex').slice(0, 16);
}

export async function ensureBundle(opts: { entryPoint: string; outDir: string; publicDir: string }): Promise<{ serveUrl: string; reused: boolean }> {
  const id = buildId();
  const stamp = join(opts.outDir, 'BUILD_ID');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === id && existsSync(opts.outDir)) {
    // 复用 bundle 时把新增/变更的 public 资源同步进去（bundle 只在构建时拷贝 public）
    cpSync(opts.publicDir, join(opts.outDir, 'public'), { recursive: true, force: true });
    return { serveUrl: opts.outDir, reused: true };
  }
  rmSync(opts.outDir, { recursive: true, force: true });
  const serveUrl = await bundle({ entryPoint: opts.entryPoint, outDir: opts.outDir, publicDir: opts.publicDir } as any);
  writeFileSync(stamp, id);
  return { serveUrl, reused: false };
}
