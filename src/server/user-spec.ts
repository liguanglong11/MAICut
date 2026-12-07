/**
 * 砚坪乐模型规格：浏览器里改完摆件（位置/旋转/尺寸）→ 存回服务器。
 *
 * 存在 data/yp-spec/latest.json（单文件真源），每次保存把上一版挪进 history/（保留 20 份）。
 * 结构：{ baseHash, savedAt, savedAtLocal, hash, bytes, spec }
 *   baseHash = 保存时页面内嵌规格的哈希（构建期注入 data-hash）——用来判断这份修改是不是
 *              基于当前构建；重建后哈希变了，旧修改就不会悄悄盖掉新模型。
 * spec 是完整的园区规格 JSON，结构与 砚坪乐/out/砚坪乐_渲染器规格.json 同构，
 * 代理（agent）直接读这个文件就能把用户的调整合入下一版。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = () => process.env.YP_SPEC_DIR ?? resolve(import.meta.dirname, '../../data/yp-spec');
const latestFile = () => join(dir(), 'latest.json');
const historyDir = () => join(dir(), 'history');
const KEEP = 20;

export type SavedUserSpec = {
  baseHash: string;
  savedAt: string;
  savedAtLocal: string;
  hash: string;
  bytes: number;
  spec: any;
};

function stamp(d = new Date()) {
  return d.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function localLabel(d: Date) {
  return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function sha256(s: string) {
  return createHash('sha256').update(s).digest('hex').slice(0, 16);
}

export function readUserSpec(): SavedUserSpec | null {
  const f = latestFile();
  if (!existsSync(f)) return null;
  try {
    const raw = readFileSync(f, 'utf8');
    return JSON.parse(raw) as SavedUserSpec;
  } catch {
    return null; // 文件坏了当没有，避免整站 500
  }
}

function rotateLatest(): void {
  const f = latestFile();
  if (!existsSync(f)) return;
  mkdirSync(historyDir(), { recursive: true });
  const target = join(historyDir(), `user-spec-${stamp()}.json`);
  renameSync(f, target);
  const files = readdirSync(historyDir()).filter((n) => n.endsWith('.json')).sort();
  for (const n of files.slice(0, Math.max(0, files.length - KEEP))) rmSync(join(historyDir(), n), { force: true });
}

export function writeUserSpec(body: any): Omit<SavedUserSpec, 'spec'> {
  const spec = body?.spec;
  if (!spec || typeof spec !== 'object' || !spec['园区']) {
    throw Object.assign(new Error('规格里没有「园区」节点，拒绝保存'), { code: 'YP_SPEC_INVALID', http: 400 });
  }
  const json = JSON.stringify(spec, null, 1);
  const now = new Date();
  const rec: SavedUserSpec = {
    baseHash: typeof body?.baseHash === 'string' ? body.baseHash.slice(0, 64) : '',
    savedAt: now.toISOString(),
    savedAtLocal: localLabel(now),
    hash: sha256(json),
    bytes: Buffer.byteLength(json),
    spec,
  };
  mkdirSync(dir(), { recursive: true });
  rotateLatest();
  const tmp = latestFile() + '.tmp';
  writeFileSync(tmp, JSON.stringify(rec, null, 1));
  renameSync(tmp, latestFile());
  return { baseHash: rec.baseHash, savedAt: rec.savedAt, savedAtLocal: rec.savedAtLocal, hash: rec.hash, bytes: rec.bytes };
}

/** 归档当前修改（代理合入下一版后调用），返回归档路径 */
export function archiveUserSpec(): string | null {
  const f = latestFile();
  if (!existsSync(f)) return null;
  mkdirSync(historyDir(), { recursive: true });
  const target = join(historyDir(), `applied-${stamp()}.json`);
  renameSync(f, target);
  return target;
}

export function userSpecFile(): string {
  return latestFile();
}

export function userSpecInfo() {
  const f = latestFile();
  const st = existsSync(f) ? statSync(f) : null;
  return { file: f, exists: !!st, bytes: st?.size ?? 0, mtime: st?.mtime.toISOString() ?? null };
}
