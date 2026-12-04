import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLipSyncJob, getLipSyncJob, runLipSync, type LipSyncProvider } from './lipsync.js';

const dir = mkdtempSync(join(tmpdir(), 'maicut-lipsync-'));
const prevData = process.env.MAICUT_DATA;
const image = join(dir, 'person.png');
const audio = join(dir, 'voice.wav');
const fakeIngest = async () => ({ entry: { id: 'doc_avatar' }, sentences: 1, probe: { durationSec: 60 }, stats: { asrMs: 1, totalMs: 2, chars: 3 } }) as any;
const baseDeps = {
  probe: () => 60,
  ingest: fakeIngest,
  generateFallback: (_i: string, _a: string, _s: number, out: string) => { writeFileSync(out, Buffer.from('fallback-video')); return out; },
};
const provider = (over: Partial<LipSyncProvider> = {}): LipSyncProvider => ({
  id: 'fake',
  label: 'Fake',
  pricePerMinUsd: 0.5,
  async create() { return { taskId: 't1' }; },
  async poll() { return { status: 'done', video: Buffer.from('fake-video'), costUsd: 0.25 }; },
  ...over,
});

beforeAll(() => {
  process.env.MAICUT_DATA = join(dir, 'data');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(image, Buffer.from('fake-png'));
  writeFileSync(audio, Buffer.from('fake-wav'));
});
afterAll(() => {
  if (prevData == null) delete process.env.MAICUT_DATA; else process.env.MAICUT_DATA = prevData;
  rmSync(dir, { recursive: true, force: true });
});

describe('P10 口型同步任务', () => {
  it('缺 consentId 拒绝', async () => {
    await expect(runLipSync({ image, audio, consentId: '' }, baseDeps)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
  });

  it('成本超上限拒绝', async () => {
    await expect(runLipSync({ image, audio, consentId: 'c1', maxCostUsd: 0.1 }, { ...baseDeps, provider: provider({ pricePerMinUsd: 2 }) }))
      .rejects.toMatchObject({ code: 'COST_LIMIT' });
  });

  it('供应商成功 → 入库 + 回流 P1，记录成本/厂商', async () => {
    const r = await runLipSync(
      { image, audio, consentId: 'consent_1', avatarId: 'avatar_1', voiceId: 'voice_1', title: '数字人测试' },
      { ...baseDeps, provider: provider() },
    );
    expect(r.job.status).toBe('done');
    expect(r.job.fallback).toBe(false);
    expect(r.job.costUsd).toBeCloseTo(0.25);
    expect(r.job.docId).toBe('doc_avatar');
    expect(r.job.assetSrc).toMatch(/^assets\/avatar\//);
    expect(existsSync(join(process.env.MAICUT_DATA!, r.job.assetSrc!))).toBe(true);
  });

  it('供应商失败 → 静态图回退，仍可回流', async () => {
    const bad = provider({ async create() { throw new Error('401 无 key'); } });
    const r = await runLipSync({ image, audio, consentId: 'consent_1', title: '回退' }, { ...baseDeps, provider: bad });
    expect(r.job.status).toBe('done');
    expect(r.job.fallback).toBe(true);
    expect(r.job.warnings.join(' ')).toContain('回退');
    expect(r.job.docId).toBe('doc_avatar');
  });

  it('异步创建 job id 稳定，能查到最终状态', async () => {
    const job = createLipSyncJob({ image, audio, consentId: 'consent_1', title: 'async' }, { ...baseDeps, provider: provider() });
    expect(job.id).toMatch(/^ls_/);
    for (let i = 0; i < 20; i++) {
      const cur = getLipSyncJob(job.id);
      if (cur?.status === 'done' || cur?.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(getLipSyncJob(job.id)?.status).toBe('done');
    expect(getLipSyncJob(job.id)?.docId).toBe('doc_avatar');
  });
});
