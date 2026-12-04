/**
 * P10 选择性口型模板：只标记片头/片尾（或指定镜头）送口型。
 *
 * 纯函数：不调用供应商；返回带标记的新文档 + 预估。
 */
import type { DocumentT } from '../schema/document.js';
import { getLipSyncProvider } from '../ai/lipsync.js';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const shotsOf = (doc: DocumentT) => (doc.items as any[]).filter((i) => i.type === 'composite').sort((a, b) => a.from - b.from);

export type AvatarPlanItem = {
  shotId: string;
  index: number;
  fromSec: number;
  durSec: number;
  selected: boolean;
  reason: string;
  audioItemId?: string;
};

export type AvatarPlanResult = {
  doc: DocumentT;
  plan: AvatarPlanItem[];
  totalSec: number;
  estimateCostUsd: number;
  estimateSec: number;
  warnings: string[];
};

export function planAvatarLipSync(doc: DocumentT, overrides: {
  mode?: 'head-tail' | 'shots' | 'all';
  headCount?: number;
  tailCount?: number;
  shotIds?: string[];
  maxLipSyncSec?: number;
} = {}): AvatarPlanResult {
  const avatar = doc.project.avatar;
  if (!avatar) throw Object.assign(new Error('未配置数字人：缺少 project.avatar'), { code: 'AVATAR_NOT_CONFIGURED', http: 422 });
  const policy = avatar.policy ?? { mode: 'head-tail' as const, maxLipSyncSec: 45, headCount: 1, tailCount: 1 };
  const mode = overrides.mode ?? policy.mode;
  const maxSec = Number(overrides.maxLipSyncSec ?? policy.maxLipSyncSec ?? 45);
  const headCount = Number(overrides.headCount ?? policy.headCount ?? 1);
  const tailCount = Number(overrides.tailCount ?? policy.tailCount ?? 1);
  const shots = shotsOf(doc);
  if (!shots.length) throw Object.assign(new Error('没有可标记的镜头'), { code: 'NO_SHOTS', http: 422 });

  const candidates = shots.filter((s) => s.kind === 'talking' || s.kind === 'pip');
  if (!candidates.length) throw Object.assign(new Error('没有 talking/pip 镜头可做口型'), { code: 'NO_TALKING', http: 422 });

  const chosen = new Set<string>();
  if (mode === 'all') candidates.forEach((s) => chosen.add(s.id));
  else if (mode === 'shots') {
    const ids = overrides.shotIds ?? policy.shotIds ?? [];
    for (const id of ids) if (candidates.some((s) => s.id === id)) chosen.add(id);
  } else {
    candidates.slice(0, Math.max(0, headCount)).forEach((s) => chosen.add(s.id));
    candidates.slice(Math.max(0, candidates.length - Math.max(0, tailCount))).forEach((s) => chosen.add(s.id));
  }

  const d = clone(doc);
  const fps = d.project.fps;
  const warnings: string[] = [];
  const plan: AvatarPlanItem[] = [];
  let totalSec = 0;

  for (const [i, s] of shotsOf(d).entries()) {
    const want = chosen.has(s.id);
    const audio = (d.items as any[]).find((x) => x.type === 'audio' && x.track === 't_voice' && x.from === s.from);
    const durSec = +(s.durationInFrames / fps).toFixed(3);
    let selected = want;
    let reason = want ? (mode === 'all' ? '全部 talking 镜' : mode === 'shots' ? '指定镜头' : '片头/片尾') : '未选中';
    if (selected && !audio) { selected = false; reason = '缺少 TTS 音频'; warnings.push(`镜头 ${s.id} 缺少 t_voice 音频，跳过口型`); }
    if (selected && durSec < 2) { selected = false; reason = '短于 2s，provider 不支持'; warnings.push(`镜头 ${s.id} 时长 ${durSec.toFixed(2)}s <2s，跳过口型`); }
    if (selected && totalSec + durSec > maxSec + 1e-6) {
      selected = false;
      reason = `超过口型总时长上限 ${maxSec}s`;
      warnings.push(`镜头 ${s.id} 会超过 ${maxSec}s 上限，已跳过`);
    }
    if (selected) totalSec += durSec;
    s.params = { ...(s.params ?? {}), lipSync: selected, avatarAssetId: avatar.assetId };
    plan.push({ shotId: s.id, index: i + 1, fromSec: +(s.from / fps).toFixed(3), durSec, selected, reason, ...(audio ? { audioItemId: audio.id } : {}) });
  }

  const provider = getLipSyncProvider(avatar.provider);
  const factor = provider.id === 'videoretalk' ? 10.5 : 3;
  return {
    doc: d,
    plan,
    totalSec: +totalSec.toFixed(3),
    estimateCostUsd: +(provider.pricePerMinUsd * (totalSec / 60)).toFixed(4),
    estimateSec: Math.round(totalSec * factor),
    warnings,
  };
}
