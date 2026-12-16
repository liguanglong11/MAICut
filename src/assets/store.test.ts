import { describe, expect, it, beforeEach, afterAll } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { putStill, putStillFromFile, stageRenderPublicDir, syncAssetsToPublic } from './store.js';

const dirs: string[] = [];
let pub: string;

beforeEach(() => {
  const d = mkdtempSync(join(tmpdir(), 'maicut-assets-'));
  dirs.push(d);
  process.env.MAICUT_DATA = d;
  pub = mkdtempSync(join(tmpdir(), 'maicut-pub-'));
  dirs.push(pub);
});

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe('内容寻址资产', () => {
  it('同内容 → 同 hash、只写一次', () => {
    const buf = Buffer.from('fake-jpeg-bytes');
    const a = putStill(buf);
    const b = putStill(buf);
    expect(a.src).toBe(b.src);
    expect(a.src).toMatch(/^assets\/still\/[0-9a-f]{16}\.jpg$/);
    expect(readdirSync(join(process.env.MAICUT_DATA!, 'assets/still')).length).toBe(1);
  });

  it('不同内容 → 不同 hash', () => {
    expect(putStill(Buffer.from('a')).src).not.toBe(putStill(Buffer.from('b')).src);
  });

  it('syncAssetsToPublic 拷到 public/assets', () => {
    const { src } = putStill(Buffer.from('x'));
    const n = syncAssetsToPublic(pub);
    expect(n).toBe(1);
    expect(existsSync(join(pub, src))).toBe(true);
  });


  it('staged public 不修改源 public（渲染不写 Git 跟踪素材）', () => {
    const { src } = putStill(Buffer.from('data-version'));
    const original = join(pub, src);
    mkdirSync(join(pub, 'assets/still'), { recursive: true });
    writeFileSync(original, 'TRACKED-ORIGINAL');
    const stage = stageRenderPublicDir(pub);
    try {
      expect(syncAssetsToPublic(stage.dir)).toBe(1);
      expect(readFileSync(original, 'utf8')).toBe('TRACKED-ORIGINAL');
      expect(readFileSync(join(stage.dir, src), 'utf8')).toBe('data-version');
    } finally {
      stage.cleanup();
    }
    expect(existsSync(stage.dir)).toBe(false);
  });
});
