/**
 * P10 选择性口型：逐镜生成 + 内容寻址缓存。
 * 只处理 params.lipSync===true 的 talking/pip 镜头；其余镜头保持原样。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { putAssetFromFile } from '../assets/store.js';
import { probeDuration, probeMedia, resolveAssetPath } from '../export/draft.js';
import { getLipSyncProvider, type LipSyncProvider } from '../ai/lipsync.js';
import type { DocumentT } from '../schema/document.js';

const ROOT = resolve(import.meta.dirname, '../..');
const CACHE = join(ROOT, 'build/cache/lipsync');
const FFMPEG = existsSync(join(ROOT, 'bin/ffmpeg')) ? join(ROOT, 'bin/ffmpeg') : 'ffmpeg';

export type AvatarGenDeps = {
  provider?: LipSyncProvider;
  pollIntervalMs?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (done: number, total: number, shotId: string) => void;
  shouldCancel?: () => boolean;
};

export type AvatarGenResult = {
  doc: DocumentT;
  changed: string[];
  generated: number;
  failed: number;
  costUsd: number;
  elapsedMs: number;
  warnings: string[];
};

const shotsOf = (doc: DocumentT) => (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);

function fileKey(file: string): string {
  const st = statSync(file);
  return `${file}|${st.size}|${st.mtimeMs}`;
}

export async function generateAvatarShots(doc: DocumentT, deps: AvatarGenDeps = {}): Promise<AvatarGenResult> {
  const avatar = doc.project.avatar;
  if (!avatar) throw Object.assign(new Error('未配置数字人：缺少 project.avatar'), { code: 'AVATAR_NOT_CONFIGURED', http: 422 });
  const avatarAsset = (doc.assets as any)[avatar.assetId];
  const avatarFile = resolveAssetPath(avatarAsset?.url ?? avatar.assetId);
  if (!avatarFile) throw Object.assign(new Error(`人像资产不存在：${avatar.assetId}`), { code: 'AVATAR_ASSET_MISSING', http: 422 });

  const provider = deps.provider ?? getLipSyncProvider(avatar.provider);
  const fps = doc.project.fps;
  const d = JSON.parse(JSON.stringify(doc)) as DocumentT;
  const warnings: string[] = [];
  const changed: string[] = [];
  let generated = 0;
  let failed = 0;
  let costUsd = 0;
  const t0 = Date.now();
  const targets = shotsOf(d).filter((s) => s.params?.lipSync === true);
  mkdirSync(CACHE, { recursive: true });

  for (const [i, shot] of targets.entries()) {
    if (deps.shouldCancel?.()) { warnings.push('任务已取消，剩余镜头未生成'); break; }
    const audio = (d.items as any[]).find((x) => x.type === 'audio' && x.track === 't_voice' && x.from === shot.from);
    const audioFile = audio ? resolveAssetPath(String(audio.src)) : null;
    if (!audioFile) { warnings.push(`镜头 ${shot.id} 缺少音频，跳口型`); failed += 1; continue; }
    const durSec = shot.durationInFrames / fps;
    if (durSec < 2 || durSec > 120) { warnings.push(`镜头 ${shot.id} 时长 ${durSec.toFixed(1)}s 超出 provider 2–120s，跳口型`); failed += 1; continue; }

    const startFrom = Math.max(0, Number(shot.params?.lipSyncStartFromSec ?? shot.params?.startFromSec ?? 0));
    const key = createHash('sha1')
      .update(JSON.stringify({ p: provider.id, a: fileKey(avatarFile), v: fileKey(audioFile), d: durSec.toFixed(3), s: startFrom.toFixed(3) }))
      .digest('hex').slice(0, 20);
    const cacheFile = join(CACHE, `${key}.mp4`);
    let cost = 0;
    try {
      if (!existsSync(cacheFile)) {
        // 按镜头 startFromSec 取同一段运动底片，避免每镜都从第 0 秒重来
        const avatarDur = probeDuration(avatarFile) ?? 0;
        let providerAvatar = avatarFile;
        let tmpSeg: string | null = null;
        const safeStart = avatarDur > 0 && startFrom < avatarDur ? startFrom : 0;
        const segDur = avatarDur > 0 ? Math.min(durSec, Math.max(0.1, avatarDur - safeStart)) : durSec;
        if (safeStart > 0.01) {
          tmpSeg = mkdtempSync(join(tmpdir(), 'maicut-avseg-'));
          providerAvatar = join(tmpSeg, 'seg.mp4');
          execFileSync(FFMPEG, ['-y', '-v', 'error', '-ss', String(safeStart), '-t', String(segDur), '-i', avatarFile, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', providerAvatar], { maxBuffer: 32 * 1024 * 1024, timeout: 120_000 });
        }
        let task;
        try {
          task = await provider.create({ imageFile: providerAvatar, audioFile, consentId: avatar.consentId });
        } finally {
          if (tmpSeg) rmSync(tmpSeg, { recursive: true, force: true });
        }
        const deadline = Date.now() + (deps.timeoutMs ?? 15 * 60 * 1000);
        const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
        let video: Buffer | null = null;
        while (Date.now() < deadline) {
          const p = await provider.poll(task.taskId);
          if (p.status === 'done') { video = p.video; cost = Number(p.costUsd ?? 0); break; }
          if (p.status === 'failed') throw new Error(p.error || '供应商任务失败');
          await sleep(deps.pollIntervalMs ?? 3000);
        }
        if (!video) throw new Error('口型任务超时');
        writeFileSync(cacheFile, video);
      }
      const put = putAssetFromFile(cacheFile, 'avatar', 'mp4');
      const assetId = `lip_${put.hash}`;
      const info = probeMedia(cacheFile, d.project.width, d.project.height);
      if (!(d.assets as any)[assetId]) {
        (d.assets as any)[assetId] = {
          id: assetId, hash: put.hash, type: 'video',
          durationSec: info?.durationSec ?? durSec,
          ...(info ? { width: info.width, height: info.height } : {}),
          fps, url: put.src, hasAudio: true,
          provenance: {
            source: 'avatar', aiGenerated: true, enhancedBy: provider.id,
            consentId: avatar.consentId, avatarId: avatar.avatarId ?? avatar.assetId,
            generatedForItem: shot.id, ...(cost ? { costUsd: cost } : {}),
          },
        } as any;
      }
      shot.params = { ...(shot.params ?? {}), src: put.src, startFromSec: 0, sourceInSec: 0, lipSyncStartFromSec: startFrom, generatedAssetId: assetId, lipSync: true };
      changed.push(shot.id);
      generated += 1;
      costUsd += cost;
    } catch (e: any) {
      warnings.push(`镜头 ${shot.id} 口型生成失败：${e?.message ?? e}` + '（保留原人像 + TTS）');
      failed += 1;
    }
    deps.onProgress?.(i + 1, targets.length, shot.id);
  }

  return { doc: d, changed, generated, failed, costUsd: +costUsd.toFixed(4), elapsedMs: Date.now() - t0, warnings };
}
