import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ingestVideo } from './video.js';
import { __resetStore, listDocs } from '../server/store.js';
import type { AsrSentence } from '../asr/realtime.js';

const tmp = mkdtempSync(join(tmpdir(), 'maicut-ingest-test-'));
const dataDir = join(tmp, 'data');
const prevData = process.env.MAICUT_DATA;

const probe = () => ({ durationSec: 2.4, width: 1080, height: 1920, fps: 30, rotation: 0 as const, hasAudio: true, codec: 'h264' });
const groups = (): AsrSentence[] => [
  {
    id: '1',
    text: '第一句话。',
    from: 0,
    to: 1.2,
    words: [
      { w: '第一', from: 0, to: 0.4 },
      { w: '句话。', from: 0.4, to: 1.2 },
    ],
  },
  {
    id: '2',
    text: '第二句话。',
    from: 1.4,
    to: 2.4,
    words: [
      { w: '第二', from: 1.4, to: 1.8 },
      { w: '句话。', from: 1.8, to: 2.4 },
    ],
  },
];

beforeAll(() => {
  process.env.MAICUT_DATA = dataDir;
  __resetStore();
});

afterAll(() => {
  __resetStore();
  if (prevData == null) delete process.env.MAICUT_DATA;
  else process.env.MAICUT_DATA = prevData;
  rmSync(tmp, { recursive: true, force: true });
});

const stubDeps = (transcribe: (pcm: Buffer) => Promise<AsrSentence[]>) => ({
  probe,
  extractPcm: () => Buffer.alloc(3200),
  extractVo: (_f: string, out: string) => { writeFileSync(out, Buffer.from('RIFFfakewav')); return out; },
  transcribe,
});

describe('ingestVideo 编排', () => {
  it('原片/原声入库，生成 talking+原声+字幕，标题落工程名与 meta', async () => {
    const file = join(tmp, 'talk.mp4');
    writeFileSync(file, Buffer.from('fake-mp4-bytes'));
    const r = await ingestVideo({ file, filename: 'talk.mp4', title: '口播样例' }, stubDeps(async () => groups()));

    expect(r.sentences).toBe(2);
    expect(r.entry.name).toBe('口播样例');
    expect(r.entry.doc.meta?.title).toBe('口播样例');
    const doc = r.entry.doc as any;
    expect(doc.source.assetId).toBeTruthy();
    expect(doc.source.durationSec).toBe(2.4);
    expect(doc.items.filter((i: any) => i.kind === 'talking')).toHaveLength(2);
    expect(doc.items.filter((i: any) => i.type === 'audio')).toHaveLength(2);
    expect(doc.items.filter((i: any) => i.type === 'caption')).toHaveLength(2);
    // 原片/原声都真实落盘
    expect(existsSync(resolve(dataDir, doc.items.find((i: any) => i.kind === 'talking').params.src))).toBe(true);
    expect(existsSync(resolve(dataDir, doc.items.find((i: any) => i.type === 'audio').src))).toBe(true);
  });

  it('ASR 失败：原片保留、不创建文档、错误带 original 供重试', async () => {
    const file = join(tmp, 'talk2.mp4');
    writeFileSync(file, Buffer.from('fake-mp4-bytes-2'));
    const before = listDocs().length;
    let err: any;
    try {
      await ingestVideo({ file, filename: 'talk2.mp4' }, stubDeps(async () => { throw new Error('boom'); }));
    } catch (e) {
      err = e;
    }
    expect(err?.code).toBe('ASR_FAILED');
    expect(err?.original?.assetId).toMatch(/^src_/);
    expect(existsSync(resolve(dataDir, err.original.src))).toBe(true);
    expect(listDocs().length).toBe(before);
  });
});

describe('P10 回流元数据', () => {
  it('preUploaded 生成视频 → source.avatar/consent，asset provenance 记录厂商', async () => {
    const file = join(tmp, 'avatar-gen.mp4');
    writeFileSync(file, Buffer.from('generated-video'));
    const r = await ingestVideo(
      {
        file, filename: 'avatar-gen.mp4', title: '数字人', consentId: 'consent_1', avatarId: 'avatar_1', voiceId: 'voice_1', enhancedBy: 'fake-provider',
        preUploaded: { assetId: 'av_x', assetSrc: 'assets/avatar/x.mp4', hash: 'xabcdefg', sizeBytes: 15 },
      },
      stubDeps(async () => groups()),
    );
    const doc = r.entry.doc as any;
    expect(doc.source).toMatchObject({ type: 'avatar', assetId: 'av_x', consentId: 'consent_1', avatarId: 'avatar_1', voiceId: 'voice_1' });
    expect(doc.assets.av_x.provenance).toMatchObject({ source: 'avatar', aiGenerated: true, enhancedBy: 'fake-provider', consentId: 'consent_1', avatarId: 'avatar_1' });
  });
});

describe('P8 ingest 增强', () => {
  it('音频/防抖开启：写 enhancements、告警为空、源指向增强资产', async () => {
    const file = join(tmp, 'talk-enh.mp4');
    writeFileSync(file, Buffer.from('fake-mp4-enh'));
    const deps = {
      ...stubDeps(async () => groups()),
      enhanceAudio: (_i: string, out: string) => { writeFileSync(out, Buffer.from('RIFFenhanced')); return out; },
      enhanceVideo: (_i: string, out: string) => { writeFileSync(out, Buffer.from('fake-stabilized')); return out; },
    };
    const r = await ingestVideo({ file, filename: 'talk-enh.mp4', title: '增强', enhance: { audio: true, stabilize: true } }, deps);
    expect(r.enhancements).toEqual(['video:vidstab', 'audio:afftdn+loudnorm']);
    expect(r.warnings).toEqual([]);
    const doc = r.entry.doc as any;
    const src = doc.assets[doc.source.assetId];
    expect(src.provenance.enhancements).toEqual(['video:vidstab']);
    expect(src.url).toMatch(/^assets\/upload\//);
    const vo = doc.assets[doc.items.find((i: any) => i.type === 'audio').assetId];
    expect(vo.provenance.enhancements).toEqual(['audio:afftdn+loudnorm']);
  });
});
