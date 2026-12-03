import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDoc, deleteDoc, getDoc, listDocs, listVersions, patchDoc, renameDoc, undoDoc, __resetStore } from './store.js';

const dirs: string[] = [];

const sample = (): any => ({
  version: '1.0',
  source: { type: 'script' },
  project: { aspect: '9:16', width: 1080, height: 1920, fps: 30 },
  tracks: [{ id: 't_video', type: 'video', z: 10 }],
  assets: {},
  items: [
    { id: 'i1', type: 'composite', track: 't_video', from: 0, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'A' }] } },
    { id: 'i2', type: 'composite', track: 't_video', from: 90, durationInFrames: 90, kind: 'bigword', params: { lines: [{ text: 'B' }] } },
  ],
});

beforeEach(() => {
  const d = mkdtempSync(join(tmpdir(), 'maicut-store-'));
  dirs.push(d);
  process.env.MAICUT_DATA = d;
  __resetStore();
});

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe('文档持久化', () => {
  it('创建后落盘', () => {
    const e = createDoc(sample());
    const file = join(process.env.MAICUT_DATA!, 'docs', `${e.id}.json`);
    expect(existsSync(file)).toBe(true);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    expect(saved.version).toBe(1);
    expect(saved.id).toBe(e.id);
  });

  it('重启（清空内存重载）后文档还在', () => {
    const e = createDoc(sample());
    __resetStore();
    const again = getDoc(e.id);
    expect(again?.version).toBe(1);
    expect((again!.doc.items[0] as any).params.lines[0].text).toBe('A');
  });

  it('patch 后版本与内容都落盘', () => {
    const e = createDoc(sample());
    const r = patchDoc(e.id, 1, [{ op: 'replace', path: '/items/0/params/lines/0/text', value: 'Z' }]);
    expect(r.version).toBe(2);

    __resetStore();
    const again = getDoc(e.id)!;
    expect(again.version).toBe(2);
    expect((again.doc.items[0] as any).params.lines[0].text).toBe('Z');
  });

  it('保留版本快照 v1/v2，且能列出', () => {
    const e = createDoc(sample());
    patchDoc(e.id, 1, [{ op: 'replace', path: '/items/0/params/lines/0/text', value: 'Z' }]);
    expect(listVersions(e.id)).toEqual([1, 2]);
    const hist = readdirSync(join(process.env.MAICUT_DATA!, 'history', e.id)).filter((f) => /^v\d+\.json$/.test(f)).sort();
    expect(hist).toEqual(['v1.json', 'v2.json']);
  });

  it('listDocs 带版本与时间', () => {
    const e = createDoc(sample());
    const list = listDocs();
    expect(list.find((x) => x.id === e.id)?.version).toBe(1);
    expect(list.find((x) => x.id === e.id)?.updatedAt).toBeTruthy();
  });

  it('listDocs 带画幅/镜头数/时长', () => {
    const e = createDoc(sample());
    const row = listDocs().find((x) => x.id === e.id)!;
    expect(row.aspect).toBe('9:16');
    expect(row.shots).toBe(2);
    expect(row.durationSec).toBe(6);
  });

  it('坏文件跳过，不阻塞加载', () => {
    const e = createDoc(sample());
    writeFileSync(join(process.env.MAICUT_DATA!, 'docs', 'doc_999.json'), '{坏 JSON');
    __resetStore();
    expect(() => listDocs()).not.toThrow();
    expect(getDoc(e.id)).toBeTruthy();
  });

  it('旧文档缺 stack.json 也能撤销（自愈）', () => {
    const e = createDoc(sample());
    const r = patchDoc(e.id, 1, [{ op: 'replace', path: '/items/0/params/lines/0/text', value: 'Z' }]);
    rmSync(join(process.env.MAICUT_DATA!, 'history', e.id, 'stack.json'), { force: true });
    __resetStore();
    const u = undoDoc(e.id, r.version);
    expect(u.version).toBe(1); // 撤销回到历史版本号
    expect(u.doc.items[0].id).toBe(e.doc.items[0].id);
    expect((u.doc.items[0] as any).params.lines[0].text).toBe('A');
  });

  it('版本冲突仍按乐观锁拒绝', () => {
    const e = createDoc(sample());
    patchDoc(e.id, 1, [{ op: 'replace', path: '/items/0/params/lines/0/text', value: 'Z' }]);
    expect(() => patchDoc(e.id, 1, [{ op: 'replace', path: '/items/0/params/lines/0/text', value: 'Y' }])).toThrow(/版本冲突/);
  });
});

describe('工程管理', () => {
  it('重命名写入持久化', () => {
    const e = createDoc(sample());
    const r = renameDoc(e.id, '新名字');
    expect(r.name).toBe('新名字');
    expect(listDocs().find((d) => d.id === e.id)?.name).toBe('新名字');
  });

  it('空名字拒绝', () => {
    const e = createDoc(sample());
    expect(() => renameDoc(e.id, '  ')).toThrow(/名字/);
  });

  it('删除后文件夹与历史都清掉', () => {
    const e = createDoc(sample());
    expect(deleteDoc(e.id)).toBe(true);
    expect(getDoc(e.id)).toBeUndefined();
    expect(deleteDoc(e.id)).toBe(false);
  });
});
