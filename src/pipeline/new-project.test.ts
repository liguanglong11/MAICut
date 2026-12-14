import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createProject } from './new-project.js';
import { putAsset } from '../assets/store.js';
import { mkdirSync } from 'node:fs';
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
  it('文案过长 → 413 SCRIPT_TOO_LONG（不打 TTS）', async () => {
    const prev = process.env.MAICUT_MAX_SCRIPT_CHARS;
    process.env.MAICUT_MAX_SCRIPT_CHARS = '10';
    let called = 0;
    try {
      await createProject({ aspect: '9:16', script: '这是一段超过十个字的文案内容。' }, { tts: async (...a: any[]) => { called++; return stubTts(a[0], a[1]); } });
      throw new Error('应该抛错');
    } catch (e: any) {
      expect(e.code).toBe('SCRIPT_TOO_LONG');
      expect(e.http).toBe(413);
    } finally {
      if (prev === undefined) delete process.env.MAICUT_MAX_SCRIPT_CHARS; else process.env.MAICUT_MAX_SCRIPT_CHARS = prev;
    }
    expect(called).toBe(0);
  });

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

  it('数字人模板：TTS + 片头/片尾自动标记口型', async () => {
    const adir = join(dir, 'assets', 'avatar');
    mkdirSync(adir, { recursive: true });
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=108x192:r=30:d=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(adir, 'a.mp4')]);
    const tts3 = async (_text: string, out: string) => {
      execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '3', out]);
      return { file: out, durationSec: 3, chars: _text.length };
    };
    const { entry } = await createProject(
      { aspect: '9:16', style: 'avatar', avatarSrc: 'assets/avatar/a.mp4', avatarConsentId: 'consent_1', avatarMaxSec: 10, script: '第一句。第二句。第三句。' },
      { tts: tts3 },
    );
    const d = entry.doc as any;
    const shots = d.items.filter((i: any) => i.type === 'composite');
    expect(shots).toHaveLength(3);
    expect(shots.every((s: any) => s.kind === 'talking')).toBe(true);
    expect(shots.map((s: any) => s.params.lipSync)).toEqual([true, false, true]);
    expect(d.project.avatar).toMatchObject({ assetId: 'avatar_src', consentId: 'consent_1', policy: { mode: 'head-tail', maxLipSyncSec: 10 } });
    expect(d.assets.avatar_src.url).toMatch(/^assets\/avatar\//);
    expect(d.assets.avatar_src.durationSec).toBe(9);
    expect(shots.map((s: any) => s.params.startFromSec)).toEqual([0, 3, 6]);
    expect(d.items.filter((i: any) => i.type === 'audio')).toHaveLength(3);
    expect(() => validateDocument(d)).not.toThrow();
  });

  it('图片人像：i2v 失败回退静态底片，仍可标记口型', async () => {
    const sdir = join(dir, 'assets', 'still');
    mkdirSync(sdir, { recursive: true });
    execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=720x1280', '-frames:v', '1', join(sdir, 'p.jpg')]);
    const tts3 = async (_text: string, out: string) => {
      execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '3', out]);
      return { file: out, durationSec: 3, chars: _text.length };
    };
    const { entry, warnings } = await createProject(
      { aspect: '9:16', style: 'avatar', avatarSrc: 'assets/still/p.jpg', avatarConsentId: 'consent_1', avatarMaxSec: 20, script: '第一句。第二句。第三句。' },
      { tts: tts3, motion: async () => { throw new Error('403 Free quota exhausted'); } },
    );
    const d = entry.doc as any;
    expect(warnings.join(' ')).toContain('回退静态人像底片');
    expect(d.assets.avatar_src.url).toMatch(/^assets\/avatar\//);
    expect(d.items.filter((i: any) => i.type === 'composite').map((s: any) => s.params.lipSync)).toEqual([true, false, true]);
    expect(() => validateDocument(d)).not.toThrow();
  });

  it('多机位：同一素材按句连续切段', async () => {
    // 造两个 3 秒素材（每句 1 秒），四句应轮换且各机位游标递进
    const vdir = join(dir, 'assets', 'video');
    mkdirSync(vdir, { recursive: true });
    for (const f of require('node:fs').readdirSync(vdir)) require('node:fs').rmSync(join(vdir, f), { force: true });
    for (const n of ['a.mp4', 'b.mp4']) {
      execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=108x192:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(vdir, n)]);
    }
    const { entry } = await createProject({ aspect: '9:16', style: 'talking', script: '一。二。三。四。' }, { tts: stubTts });
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    expect(shots.map((s: any) => s.params.startFromSec)).toEqual([0, 0, 1, 1]);
    expect(shots.map((s: any) => s.params.src.split('/').pop())).toEqual(['a.mp4', 'b.mp4', 'a.mp4', 'b.mp4']);
  });

  it('口播中按句插 B-roll', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', broll: true, script: '一。二。三。四。' },
      { tts: stubTts, matchBroll: async (t) => (t.includes('二') ? { src: 'assets/video/broll.mp4', score: 0.9 } : null) },
    );
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    expect(shots.map((s: any) => s.kind)).toEqual(['talking', 'broll', 'talking', 'talking']);
    expect(shots[1].params.src).toBe('assets/video/broll.mp4');
    expect(() => validateDocument(entry.doc)).not.toThrow();
  });

  it('B-roll 最多 40%', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', broll: true, script: '一。二。三。四。五。六。' },
      { tts: stubTts, matchBroll: async () => ({ src: 'assets/video/x.mp4', score: 0.9 }) },
    );
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    const broll = shots.filter((s: any) => s.kind === 'broll').length;
    expect(broll).toBeLessThanOrEqual(Math.ceil(6 * 0.4));
  });

  it('B-roll 间隔：每 3 句才试一次', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', broll: true, brollInterval: 3, script: '一。二。三。四。五。六。' },
      { tts: stubTts, matchBroll: async () => ({ src: 'assets/video/x.mp4', score: 0.9 }) },
    );
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    expect(shots.map((s: any) => s.kind).filter((k: string) => k === 'broll')).toHaveLength(2); // 第 2、5 句
  });

  it('太短的句子不插 B-roll', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', broll: true, brollMinSec: 1.5, script: '一。二。三。四。' },
      { tts: stubTts, matchBroll: async () => ({ src: 'assets/video/x.mp4', score: 0.9 }) },
    );
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    expect(shots.every((s: any) => s.kind === 'talking')).toBe(true);
  });

  it('素材短于句子时循环播放', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', broll: true, script: '一。二。三。' },
      { tts: stubTts, matchBroll: async () => ({ src: 'assets/video/x.mp4', score: 0.9, durationSec: 0.5 }) },
    );
    const shot = (entry.doc.items as any[]).find((i: any) => i.kind === 'broll');
    expect(shot.params.loop).toBe(true);
    expect(shot.params.clipDurSec).toBe(0.5);
    expect(shot.params.speed).toBe(1);
  });

  it('对话识别：同一说话人固定机位', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', style: 'talking', script: '大家好。我问价格。他说三百。好的。' },
      { tts: stubTts },
    );
    const shots = (entry.doc.items as any[]).filter((i: any) => i.type === 'composite');
    const srcs = shots.map((s: any) => s.params.src);
    expect(shots.map((s: any) => s.reason)).toEqual(['speaker:A', 'speaker:A', 'speaker:B', 'speaker:A']);
    expect(srcs[0]).toBe(srcs[3]);
    expect(srcs[2]).not.toBe(srcs[0]);
  });

  it('J-cut：下一句旁白提前 0.3s', async () => {
    const { entry } = await createProject({ aspect: '9:16', script: '第一句。第二句。' }, { tts: stubTts });
    const vo2 = (entry.doc.items as any[]).find((i: any) => i.id === 'vo2');
    const vo1 = (entry.doc.items as any[]).find((i: any) => i.id === 'vo1');
    expect(vo1.from).toBe(0);
    // 默认 0，不提前
    expect(vo2.from).toBe(30);
    const { entry: e2 } = await createProject({ aspect: '9:16', script: '第一句。第二句。', jcutSec: 0.3 }, { tts: stubTts });
    const v2 = (e2.doc.items as any[]).find((i: any) => i.id === 'vo2');
    expect(v2.from).toBe(30 - 9);
  });

  it('ASR 词时间偏移正确（相对句首）', async () => {
    const { entry } = await createProject(
      { aspect: '9:16', script: '第一句。第二句。' },
      {
        tts: stubTts,
        align: async () => [{ w: '第二', from: 0.2, to: 0.6 }, { w: '句', from: 0.6, to: 0.9 }],
      },
    );
    const c2 = (entry.doc.items as any[]).filter((i: any) => i.type === 'caption')[1];
    const words = c2.cues[0].words;
    expect(words[0]).toMatchObject({ w: '第二', from: 0.2, to: 0.6 });
    expect(words[1]).toMatchObject({ w: '句', from: 0.6, to: 0.9 });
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
