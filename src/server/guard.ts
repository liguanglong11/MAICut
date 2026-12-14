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
import { createHash, timingSafeEqual } from 'node:crypto';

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


/* ── 可选访问令牌（MAICUT_TOKEN） ───────────────────────────────────────
 * 设了 MAICUT_TOKEN 才生效（不设 = 本机自用，行为不变）。
 * 三种带法：请求头 `x-maicut-token: <token>`、`Authorization: Bearer <token>`、
 * Cookie `maicut_token=<token>`（浏览器：打开 `/…?token=<token>` 一次，服务端种 cookie
 * 并 302 把 token 从地址栏抹掉，之后同源 fetch 自带 cookie）。
 * 校验用 sha256 + timingSafeEqual，避免按字节比较的时序侧信道。
 */
export const TOKEN_COOKIE = 'maicut_token';

export function tokenConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.MAICUT_TOKEN ?? '').trim().length > 0;
}

export function tokenMatches(given: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const expect = String(env.MAICUT_TOKEN ?? '').trim();
  if (!expect) return true;
  const a = createHash('sha256').update(String(given ?? '')).digest();
  const b = createHash('sha256').update(expect).digest();
  return timingSafeEqual(a, b);
}

export type TokenCarrier = 'header' | 'bearer' | 'cookie' | 'query';

export function tokenFromRequest(headers: IncomingHttpHeaders, url: URL): { token: string; from: TokenCarrier } | null {
  const h = headers['x-maicut-token'];
  if (typeof h === 'string' && h.trim()) return { token: h.trim(), from: 'header' };
  const auth = headers.authorization;
  if (typeof auth === 'string' && /^Bearer\s+/i.test(auth)) return { token: auth.replace(/^Bearer\s+/i, '').trim(), from: 'bearer' };
  const cookie = headers.cookie;
  if (typeof cookie === 'string') {
    for (const part of cookie.split(';')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      if (part.slice(0, i).trim() === TOKEN_COOKIE) {
        try { return { token: decodeURIComponent(part.slice(i + 1).trim()), from: 'cookie' }; } catch { return { token: part.slice(i + 1).trim(), from: 'cookie' }; }
      }
    }
  }
  const q = url.searchParams.get('token');
  if (q) return { token: q, from: 'query' };
  return null;
}

/** 种 cookie 用；https 反向代理（x-forwarded-proto=https）时加 Secure。 */
export function tokenCookie(token: string, secure: boolean, maxAgeDays = 30): string {
  return `${TOKEN_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeDays * 24 * 3600}${secure ? '; Secure' : ''}`;
}
