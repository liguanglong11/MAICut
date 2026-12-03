import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createProject } from './new-project.js';
import { putAsset } from '../assets/store.js';
import { validateDocument } from '../schema/document.js';

const ROOT = resolve(import.meta.dirname, '../..');
const FFMPEG = join(ROOT, 'bin/ffmpeg');
const dir = mkdtempSync(join(tmpdir(), 'maicut-newproj-'));

beforeAll(() => {
  process.env.MAICUT_DATA = dir;
  putAsset(Buffer.from('fake-video'), 'video', 'mp4');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const stubTts = async (_text: string, out: string) => {
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '1', out]);
  return { file: out, durationSec: 1, chars: _text.length };
};

describe('新建项目', () => {
  it('文案 → 配音 → 排镜 → 文档', async () => {
    const { entry } = await createProject({ aspect: '9:16', script: '大家好。今天讲三点。第一先看成本。' }, { tts: stubTts });
    const d = entry.doc as any;
    expect(d.items.filter((i: any) => i.type === 'composite').length).toBeGreaterThanOrEqual(3);
    expect(d.items.filter((i: any) => i.type === 'audio')).toHaveLength(3);
    expect(Object.keys(d.assets).length).toBe(3);
    expect(() => validateDocument(d)).not.toThrow();
    expect(existsSync(join(dir, 'docs', `${entry.id}.json`))).toBe(true);
  });

  it('口播版式：每句一个 talking 镜头 + 字幕', async () => {
    const { entry } = await createProject({ aspect: '9:16', style: 'talking', script: '第一句。第二句。' }, { tts: stubTts });
    const d = entry.doc as any;
    const shots = d.items.filter((i: any) => i.type === 'composite');
    expect(shots.map((s: any) => s.kind)).toEqual(['talking', 'talking']);
    expect(shots[0].params.src).toMatch(/^assets\/video\//);
    expect(d.items.filter((i: any) => i.type === 'caption')).toHaveLength(2);
    expect(() => validateDocument(d)).not.toThrow();
  });

  it('画中画版式带背景图', async () => {
    const { entry } = await createProject({ aspect: '9:16', style: 'pip', script: '一句。' }, { tts: stubTts });
    const shot = (entry.doc.items as any[]).find((i: any) => i.type === 'composite');
    expect(shot.kind).toBe('pip');
    expect(shot.params.src).toMatch(/^assets\/video\//);
    expect(() => validateDocument(entry.doc)).not.toThrow();
  });

  it('横屏项目尺寸正确', async () => {
    const { entry } = await createProject({ aspect: '16:9', script: '横屏测试。' }, { tts: stubTts });
    expect(entry.doc.project.width).toBe(1920);
    expect(entry.doc.project.height).toBe(1080);
  });

  it('空文案拒绝', async () => {
    await expect(createProject({ aspect: '9:16', script: '  ' }, { tts: stubTts })).rejects.toThrow(/文案/);
  });
});
