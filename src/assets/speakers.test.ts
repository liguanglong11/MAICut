import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importSpeaker, listSpeakers, removeSpeaker } from './speakers.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-spk-'));
beforeAll(() => { process.env.MAICUT_DATA = dir; });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// 1x1 的最小 MP4 头不合法，导出器只探测时长，失败即 0；这里验证导入/列表/删除链路
const dataUrl = 'data:video/mp4;base64,' + Buffer.alloc(4096, 1).toString('base64');

describe('口播素材', () => {
  it('导入 → 列表 → 删除', async () => {
    const a = await importSpeaker(dataUrl);
    expect(a.src).toMatch(/^assets\/video\//);
    const list = listSpeakers();
    expect(list.some((x) => x.name === a.name)).toBe(true);
    const ok = removeSpeaker(a.name);
    expect(ok).toBe(true);
    expect(listSpeakers().some((x) => x.name === a.name)).toBe(false);
  });

  it('文件名不合法拒绝删除', () => {
    expect(() => removeSpeaker('../x.mp4')).toThrow(/不合法/);
  });
});
