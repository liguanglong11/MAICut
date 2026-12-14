/**
 * 请求来源闸门（2026-12-14 安全审计）
 *
 * 服务只监听 127.0.0.1，但这**不代表只有本机能用**：浏览器里任何一个网页
 * 都可以向 http://127.0.0.1:8902 发请求。之前 API 回的是
 * `Access-Control-Allow-Origin: *` + 放行所有方法/头，于是恶意页面能静默
 * 调 `POST /api/new-project`（花 TTS 的钱）、`DELETE /api/doc/:id`（删工程）、
 * `POST /api/ingest/video`……这就是 drive-by localhost 攻击。
 *
 * 两道闸（纯函数，便于测）：
 *  1. **Host 白名单**：默认只认 localhost / 127.0.0.1 / [::1]。
 *     防 DNS rebinding：attacker.com 解析到 127.0.0.1 时，Host 仍是 attacker.com。
 *     远程/隧道（Tailscale Funnel 等）访问时，用 `MAICUT_ALLOWED_HOSTS`
 *     逗号分隔加白（写 host 或 host:port，大小写不敏感）。
 *  2. **Origin 校验**：浏览器带来的 Origin 必须与 Host 同源，或在白名单里。
 *     没有 Origin 的请求（curl / node fetch / 同源导航）放行。
 */
import type { IncomingHttpHeaders } from 'node:http';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export type GuardFail = { status: number; code: string; error: string };

export function allowedHostList(env: NodeJS.ProcessEnv = process.env): string[] {
  return String(env.MAICUT_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** `Host` 头 → 主机名（去掉端口和 IPv6 方括号）。`[::1]:8902` → `::1` */
export function hostnameOf(hostHeader: string): string {
  const h = String(hostHeader ?? '').trim().toLowerCase();
  if (h.startsWith('[')) {
    const i = h.indexOf(']');
    return i > 0 ? h.slice(1, i) : h;
  }
  const i = h.lastIndexOf(':');
  return i >= 0 && h.indexOf(':') === i ? h.slice(0, i) : h;
}

export function hostAllowed(hostHeader: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!hostHeader) return true; // HTTP/1.1 必有；真缺了不因为缺头就拒（curl 总会带）
  const host = hostHeader.trim().toLowerCase();
  const name = hostnameOf(host);
  if (LOCAL_HOSTS.has(name)) return true;
  const list = allowedHostList(env);
  if (!list.length) return false;
  return list.some((a) => a === host || a === name);
}

export function originAllowed(origin: string | undefined, hostHeader: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!origin) return true;
  if (origin === 'null') return false; // file:// / sandbox iframe / data: 页面
  let u: URL;
  try { u = new URL(origin); } catch { return false; }
  if (hostHeader && u.host.toLowerCase() === hostHeader.trim().toLowerCase()) return true;
  const list = allowedHostList(env);
  return list.some((a) => a === u.host.toLowerCase() || a === u.hostname.toLowerCase());
}

/** null = 放行；否则给出 403 的 code / error。 */
export function guardRequest(headers: IncomingHttpHeaders, env: NodeJS.ProcessEnv = process.env): GuardFail | null {
  const host = typeof headers.host === 'string' ? headers.host : undefined;
  if (!hostAllowed(host, env)) {
    return {
      status: 403,
      code: 'HOST_NOT_ALLOWED',
      error: `Host 不在白名单：${host ?? '(无)'}（远程访问请设 MAICUT_ALLOWED_HOSTS）`,
    };
  }
  const origin = typeof headers.origin === 'string' ? headers.origin : undefined;
  if (!originAllowed(origin, host, env)) {
    return { status: 403, code: 'ORIGIN_NOT_ALLOWED', error: `跨源请求被拒绝：${origin}` };
  }
  return null;
}
