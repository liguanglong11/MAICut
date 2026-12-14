/**
 * 付费 / 外部 AI 接口限速（2026-12-14 安全审计第 4 轮）
 *
 * 为什么要：`/api/new-project`（TTS+ASR）、`/chat`（LLM）、`/translate-captions`（LLM）、
 * `broll/candidates`（embedding）、`/lipsync/jobs`（VideoRetalk）、`avatar/generate`（i2v）
 * 都是**按次/按字真花钱**的外部调用。之前没有任何上限：脚本写错循环 / token 泄露
 * 就可能一夜把百炼额度打穿。
 *
 * 做法：60s 滑动窗口，全进程一个 `ai` 桶（单用户工具，不需要按 IP 分桶）。
 * 只拦「付费路径 + POST/PATCH」，普通读写/渲染完全不受影响。
 * `MAICUT_RATE_LIMIT_RPM`：每分钟次数，默认 60；`0` 关闭。
 */
const hits = new Map<string, number[]>();

export function rateLimitRpm(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.MAICUT_RATE_LIMIT_RPM ?? 60);
  return Number.isFinite(n) && n > 0 ? n : 0; // 0/非法 = 关闭
}

export type RateLimitResult = { allowed: boolean; retryAfterSec: number; remaining: number };

export function hitRateLimit(key: string, now = Date.now(), rpm = rateLimitRpm()): RateLimitResult {
  if (rpm <= 0) return { allowed: true, retryAfterSec: 0, remaining: Number.POSITIVE_INFINITY };
  const arr = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= rpm) {
    hits.set(key, arr);
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((60_000 - (now - arr[0])) / 1000)), remaining: 0 };
  }
  arr.push(now);
  hits.set(key, arr);
  return { allowed: true, retryAfterSec: 0, remaining: rpm - arr.length };
}

const PAID_PATTERNS: RegExp[] = [
  /^\/api\/new-project$/,
  /^\/api\/ingest\/(video|audio)$/,
  /^\/api\/lipsync\/jobs$/,
  /^\/api\/doc\/[^/]+\/(chat|translate-captions|avatar\/generate|broll\/candidates|auto-broll-plan)$/,
  /^\/api\/speaker-assets\/import$/,
];

/** 这个请求会不会打外部 AI（花钱）。是 → 桶名；否 → null */
export function paidBucket(method: string, path: string): string | null {
  if (method !== 'POST' && method !== 'PATCH') return null;
  return PAID_PATTERNS.some((re) => re.test(path)) ? 'ai' : null;
}

/** 测试用：清空桶 */
export function __resetRateLimit(): void {
  hits.clear();
}
