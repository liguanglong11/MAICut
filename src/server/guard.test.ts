import { describe, expect, it } from 'vitest';
import { guardRequest, hostAllowed, hostnameOf, originAllowed } from './guard.js';

const env = {} as NodeJS.ProcessEnv;

describe('Host 白名单', () => {
  it('主机名解析（端口/IPv6）', () => {
    expect(hostnameOf('127.0.0.1:8902')).toBe('127.0.0.1');
    expect(hostnameOf('LOCALHOST:80')).toBe('localhost');
    expect(hostnameOf('[::1]:8902')).toBe('::1');
    expect(hostnameOf('fnos-nas-1-2.tail2b10a6.ts.net')).toBe('fnos-nas-1-2.tail2b10a6.ts.net');
  });

  it('默认只认本机', () => {
    expect(hostAllowed('127.0.0.1:8902', env)).toBe(true);
    expect(hostAllowed('localhost:8902', env)).toBe(true);
    expect(hostAllowed('[::1]:8902', env)).toBe(true);
    expect(hostAllowed('evil.example', env)).toBe(false); // DNS rebinding
    expect(hostAllowed('evil.example:8902', env)).toBe(false);
  });

  it('MAICUT_ALLOWED_HOSTS 可加白（host 或 host:port）', () => {
    const e = { MAICUT_ALLOWED_HOSTS: 'nas.example, 192.168.1.9:8902' } as any;
    expect(hostAllowed('nas.example', e)).toBe(true);
    expect(hostAllowed('nas.example:443', e)).toBe(true);
    expect(hostAllowed('192.168.1.9:8902', e)).toBe(true);
    expect(hostAllowed('192.168.1.10:8902', e)).toBe(false);
  });
});

describe('Origin 同源校验', () => {
  it('同源放行、跨源拒绝', () => {
    expect(originAllowed('http://127.0.0.1:8902', '127.0.0.1:8902', env)).toBe(true);
    expect(originAllowed('http://evil.example', '127.0.0.1:8902', env)).toBe(false);
    // 同 Host 的 Origin 算同源（真正拦住 DNS rebinding 的是 Host 白名单那一层）
    expect(originAllowed('https://evil.example', 'evil.example', env)).toBe(true);
    expect(guardRequest({ host: 'evil.example', origin: 'https://evil.example' }, env)?.code).toBe('HOST_NOT_ALLOWED');
  });
  it('没有 Origin（curl/脚本）放行；null 源拒绝', () => {
    expect(originAllowed(undefined, '127.0.0.1:8902', env)).toBe(true);
    expect(originAllowed('null', '127.0.0.1:8902', env)).toBe(false);
  });
  it('白名单里的 origin 放行', () => {
    const e = { MAICUT_ALLOWED_HOSTS: 'nas.example' } as any;
    expect(originAllowed('https://nas.example', 'nas.example', e)).toBe(true);
    expect(originAllowed('https://nas.example', '127.0.0.1:8902', e)).toBe(true);
  });
});

describe('guardRequest', () => {
  it('本机请求放行', () => {
    expect(guardRequest({ host: '127.0.0.1:8902' }, env)).toBeNull();
    expect(guardRequest({ host: '127.0.0.1:8902', origin: 'http://127.0.0.1:8902' }, env)).toBeNull();
  });
  it('DNS rebinding 的 Host 被拒（403 HOST_NOT_ALLOWED）', () => {
    const g = guardRequest({ host: 'evil.example', origin: 'http://evil.example' }, env);
    expect(g?.status).toBe(403);
    expect(g?.code).toBe('HOST_NOT_ALLOWED');
  });
  it('恶意网页的跨源请求被拒（403 ORIGIN_NOT_ALLOWED）', () => {
    const g = guardRequest({ host: '127.0.0.1:8902', origin: 'http://evil.example' }, env);
    expect(g?.status).toBe(403);
    expect(g?.code).toBe('ORIGIN_NOT_ALLOWED');
  });
});
