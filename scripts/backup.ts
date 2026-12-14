#!/usr/bin/env tsx
/**
 * 数据备份：默认 docs/history + PROJECT.md；--with-assets 连 assets 一起。
 * 不包含 .env.local（密钥）、build、缓存。输出 build/backups/*.tar.gz + manifest。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
const outDir = join(ROOT, 'build/backups');
mkdirSync(outDir, { recursive: true });
const withAssets = process.argv.includes('--with-assets');
const paths = ['data/docs', 'data/history', 'data/trash', 'data/enhance-jobs', 'data/enhance-jobs.json', 'docs/PROJECT.md', ...(withAssets ? ['data/assets'] : [])].filter((p) => existsSync(join(ROOT, p)));
if (!paths.length) throw new Error('没有可备份的数据（data/docs、data/history 均不存在）');
const out = join(outDir, `maicut-${stamp}${withAssets ? '-assets' : ''}.tar.gz`);
execFileSync('tar', ['-czf', out, '-C', ROOT, ...paths], { stdio: 'inherit' });
const buf = readFileSync(out);
const manifest = {
  createdAt: new Date().toISOString(),
  archive: out,
  sizeBytes: statSync(out).size,
  sha256: createHash('sha256').update(buf).digest('hex'),
  includes: paths,
  excludes: ['.env.local', 'build/', 'data/cache', 'node_modules/'],
};
writeFileSync(out.replace(/\.tar\.gz$/, '.manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`备份完成：${out}`);
console.log(`大小 ${(manifest.sizeBytes / 1024 / 1024).toFixed(1)}MB · sha256 ${manifest.sha256.slice(0, 16)}…`);
console.log('恢复：tar -xzf <archive> -C <项目根>');
