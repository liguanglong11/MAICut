import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import {
  CAPABILITIES,
  invokeProvider,
  ProviderDirectory,
  PROVIDER_ERROR_CODES,
  type Capability,
  type ProviderErrorCode,
  type ProviderUsage,
} from '../src/provider/contract';
import { ScriptedFakeProvider } from '../src/provider/fake-provider';
import { artifact } from './helpers';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const DESIGN = path.join(ROOT, 'research/g1-batch-b/design');
const SRC = path.join(ROOT, 'research/g1-batch-b/src');

const USAGE: ProviderUsage = { unit: 'requests', inputUnits: 1, outputUnits: 1, source: 'provider' };
const SAMPLES: Record<Capability, { request: unknown; value: unknown; usage: ProviderUsage }> = {
  text: { request: { messages: [{ role: 'user', content: 'hello' }] }, value: { text: 'hello' }, usage: { ...USAGE, unit: 'tokens', inputUnits: 2, outputUnits: 3 } },
  tts: { request: { text: 'hello', format: 'mp3' }, value: { audio: artifact('a') }, usage: { ...USAGE, unit: 'characters', inputUnits: 5 } },
  asr: { request: { audio: artifact('a'), timestamps: true }, value: { text: 'hello' }, usage: { ...USAGE, unit: 'seconds', inputUnits: 2 } },
  embedding: { request: { texts: ['hello'], dimensions: 2 }, value: { vectors: [[1, 2]] }, usage: { ...USAGE, unit: 'tokens', inputUnits: 2 } },
  vision: { request: { operation: 'analyze-image', inputRefs: [artifact('a')] }, value: { artifacts: [artifact('a')] }, usage: { ...USAGE, unit: 'images', inputUnits: 1 } },
};
const CTX = (requestId: string, extra: { timeoutMs?: number; signal?: AbortSignal } = {}) => ({ requestId, timeoutMs: 1000, ...extra });

const FAIL = (code: ProviderErrorCode, delivery: 'not_sent' | 'maybe_sent' | 'unknown' | 'completed' = 'unknown', retryable = false) => ({
  status: 'failed' as const,
  error: { code, message: `synthetic ${code}`, retryable, delivery },
});

describe('VAL-14 — D-14 provider contract and fake-provider tests', () => {
  it('V14-01 — contract covers exactly the five capabilities with unified outcome contract', () => {
    const doc = fs.readFileSync(path.join(DESIGN, 'VAL-14-PROVIDER-CONTRACT-REVIEW.md'), 'utf8');
    expect(CAPABILITIES).toEqual(['text', 'tts', 'asr', 'embedding', 'vision']);
    for (const cap of CAPABILITIES) expect(doc).toContain(`| ${cap} |`);
    for (const token of ['requestId', 'ProviderUsage', 'ProviderError', 'retryable', 'pending', 'providerRef', 'timeout']) expect(doc).toContain(token);
    expect(doc).toContain('five only');
  });

  it('V14-02 — fake success for each capability returns normalized value, usage and requestId echo', async () => {
    for (const cap of CAPABILITIES) {
      const fake = new ScriptedFakeProvider({ providerId: 'fake-v14-02' });
      fake.pushOutcome(cap, { status: 'succeeded', value: SAMPLES[cap].value, usage: SAMPLES[cap].usage });
      const rid = `v14-02-${cap}`;
      const out = await invokeProvider(fake, cap, SAMPLES[cap].request, CTX(rid));
      expect(out.status, cap).toBe('succeeded');
      if (out.status !== 'succeeded') throw new Error(`expected success for ${cap}`);
      expect(out.requestId).toBe(rid);
      expect(out.value).toEqual(SAMPLES[cap].value);
      expect(out.usage).toEqual(SAMPLES[cap].usage);
      expect(Object.keys(out.value as Record<string, unknown>).sort()).toEqual(Object.keys(SAMPLES[cap].value as Record<string, unknown>).sort());
      expect(JSON.stringify(out.value)).not.toMatch(/dashscope|request_id|raw_provider|usage_metadata/i);
    }
  });

  it('V14-03 — distinct requestIds and same requestId preserved on lookup; providerRef stays opaque/separate', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'one' } });
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'two' } });
    const one = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-1'));
    const two = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-2'));
    expect(one.requestId).toBe('req-1');
    expect(two.requestId).toBe('req-2');
    expect(new Set([one.requestId, two.requestId]).size).toBe(2);
    const ref = 'opaque-provider-reference-v14-03';
    fake.pushOutcome('text', { status: 'pending', providerRef: ref });
    const p = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-3'));
    expect(p.status).toBe('pending');
    if (p.status !== 'pending') throw new Error('expected pending');
    expect(p.requestId).toBe('req-3');
    expect(p.providerRef).toBe(ref);
    expect(p.providerRef).not.toBe(p.requestId);
    fake.pushLookupOutcome('req-3', { status: 'succeeded', value: { text: 'polled' } });
    const looked = await fake.lookup!({ requestId: 'req-3', providerRef: p.providerRef, timeoutMs: 1000 });
    expect(looked.requestId).toBe('req-3');
    expect(looked.status).toBe('succeeded');
    expect(fake.log.map((x) => x.requestId).slice(0, 3)).toEqual(['req-1', 'req-2', 'req-3']);
  });

  it('V14-04 — timeout/maybe-sent is not success; no automatic second provider attempt', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', FAIL('TIMEOUT', 'maybe_sent', true));
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'must not be reached automatically' } });
    const out = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('v14-04'));
    expect(out.status).toBe('failed');
    if (out.status !== 'failed') throw new Error('expected timeout failure');
    expect(out.error.code).toBe('TIMEOUT');
    expect(out.error.delivery).toBe('maybe_sent');
    expect(fake.log).toHaveLength(1); // no hidden auto retry
    expect('accepted' in out).toBe(false);
  });

  it('V14-05 — structured error categories, no raw vendor error, retry remains a decision', async () => {
    const codes: ProviderErrorCode[] = ['INVALID_REQUEST', 'AUTH', 'RATE_LIMITED', 'QUOTA', 'PROVIDER_REJECTED', 'TRANSIENT', 'CANCELED'];
    const fake = new ScriptedFakeProvider();
    for (const code of codes) fake.pushOutcome('text', FAIL(code, code === 'TRANSIENT' || code === 'RATE_LIMITED' ? 'maybe_sent' : 'not_sent', code === 'TRANSIENT' || code === 'RATE_LIMITED'));
    for (const code of codes) {
      const out = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX(`v14-05-${code}`));
      expect(out.status, code).toBe('failed');
      if (out.status !== 'failed') throw new Error('expected failure');
      expect(out.error.code).toBe(code);
      expect(typeof out.error.message).toBe('string');
      expect(typeof out.error.retryable).toBe('boolean');
      expect(['not_sent', 'maybe_sent', 'unknown', 'completed']).toContain(out.error.delivery);
      expect(['code', 'message', 'retryable', 'delivery', ...(out.error.providerRef ? ['providerRef'] : [])].sort()).toEqual(Object.keys(out.error).sort());
    }
    expect(fake.log).toHaveLength(codes.length); // classification only: no auto retry
    expect(PROVIDER_ERROR_CODES).toEqual(expect.arrayContaining(codes));
  });

  it('V14-06 — explicit retry/lookup keeps same requestId; no lookup is explicit manual/unknown, no blind retry', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', FAIL('INVALID_REQUEST', 'not_sent', false));
    const first = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-retry'));
    expect(first.status).toBe('failed');
    if (first.status !== 'failed') throw new Error('expected safe failure');
    expect(first.error.delivery).toBe('not_sent');
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'retry ok' } });
    const retried = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-retry'));
    expect(retried.status).toBe('succeeded');
    expect(retried.requestId).toBe('req-retry');
    expect(fake.log.map((x) => x.requestId)).toEqual(['req-retry', 'req-retry']);

    const noLookup = new ScriptedFakeProvider({ lookup: false });
    noLookup.pushOutcome('text', { status: 'pending', providerRef: 'opaque-unknown-v14-06' });
    const pending = await invokeProvider(noLookup, 'text', SAMPLES.text.request, CTX('req-no-lookup'));
    expect(pending.status).toBe('pending');
    expect(pending.requestId).toBe('req-no-lookup');
    expect(noLookup.lookup).toBeUndefined(); // absence explicit, caller must use manual/unknown path
    expect(noLookup.log).toHaveLength(1); // no blind retry
  });

  it('V14-07 — pending→success and pending→failed/timeout via lookup; requestId retained; lookup absence explicit', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', { status: 'pending', providerRef: 'opaque-07-success' });
    const p1 = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-07-success'));
    expect(p1.status).toBe('pending');
    fake.pushLookupOutcome('req-07-success', { status: 'succeeded', value: { text: 'eventual' }, usage: USAGE });
    const l1 = await fake.lookup!({ requestId: 'req-07-success', providerRef: (p1 as { providerRef: string }).providerRef, timeoutMs: 1000 });
    expect(l1.status).toBe('succeeded');
    expect(l1.requestId).toBe('req-07-success');
    if (l1.status === 'succeeded') expect(l1.value).toEqual({ text: 'eventual' });

    fake.pushOutcome('text', { status: 'pending', providerRef: 'opaque-07-timeout' });
    const p2 = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('req-07-timeout'));
    expect(p2.status).toBe('pending');
    fake.pushLookupOutcome('req-07-timeout', FAIL('TIMEOUT', 'maybe_sent', true));
    const l2 = await fake.lookup!({ requestId: 'req-07-timeout', providerRef: (p2 as { providerRef: string }).providerRef, timeoutMs: 1000 });
    expect(l2.status).toBe('failed');
    expect(l2.requestId).toBe('req-07-timeout');
    if (l2.status === 'failed') expect(l2.error.code).toBe('TIMEOUT');

    const unknownLookup = await fake.lookup!({ requestId: 'never-seen', timeoutMs: 1000 });
    expect(unknownLookup.status).toBe('failed');
    expect(unknownLookup.requestId).toBe('never-seen');
    if (unknownLookup.status === 'failed') expect(unknownLookup.error.code).toBe('INTERNAL');
  });

  it('V14-08 — cancellation returns CANCELED when provable; ambiguous remains UNKNOWN not success', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'should not run' } });
    const controller = new AbortController();
    controller.abort();
    const out = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('v14-08-cancel', { signal: controller.signal }));
    expect(out.status).toBe('failed');
    if (out.status !== 'failed') throw new Error('expected cancel failure');
    expect(out.error.code).toBe('CANCELED');
    expect(out.error.delivery).toBe('not_sent');

    const ambiguous = new ScriptedFakeProvider();
    ambiguous.pushOutcome('text', FAIL('TIMEOUT', 'maybe_sent', true));
    const amb = await invokeProvider(ambiguous, 'text', SAMPLES.text.request, CTX('v14-08-unknown'));
    expect(amb.status).toBe('failed');
    if (amb.status === 'failed') expect(amb.error.delivery).toBe('maybe_sent');
    expect(fake.log).toHaveLength(1);
  });

  it('V14-09 — malformed/unsupported requests rejected before invoking provider; no side effect', async () => {
    const fake = new ScriptedFakeProvider();
    const before = fake.log.length;
    for (const cap of CAPABILITIES) {
      const out = await invokeProvider(fake, cap, {}, CTX(`v14-09-${cap}`));
      expect(out.status, cap).toBe('failed');
      if (out.status === 'failed') expect(out.error.code).toBe('INVALID_REQUEST');
    }
    const unknownCap = await invokeProvider(fake, 'audio' as Capability, SAMPLES.text.request, CTX('v14-09-unsupported'));
    expect(unknownCap.status).toBe('failed');
    if (unknownCap.status === 'failed') expect(unknownCap.error.code).toBe('UNSUPPORTED');
    expect(fake.log.length).toBe(before);

    const limited = new ScriptedFakeProvider({ capabilities: ['text'] });
    limited.pushOutcome('tts', { status: 'succeeded', value: SAMPLES.tts.value });
    const unsupported = await invokeProvider(limited, 'tts', SAMPLES.tts.request, CTX('v14-09-no-tts'));
    expect(unsupported.status).toBe('failed');
    if (unsupported.status === 'failed') expect(unsupported.error.code).toBe('UNSUPPORTED');
    expect(limited.log).toHaveLength(0);
  });

  it('V14-10 — missing usage stays absent/unknown, not fabricated', async () => {
    const fake = new ScriptedFakeProvider();
    fake.pushOutcome('text', { status: 'succeeded', value: { text: 'no usage' } });
    const out = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('v14-10'));
    expect(out.status).toBe('succeeded');
    expect(out.usage).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(out, 'usage')).toBe(false);
  });

  it('V14-11 — fake audit log has zero real network, capability/requestId/request hash, no secrets', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const fake = new ScriptedFakeProvider({ providerId: 'fake-audit' });
      fake.pushOutcome('text', { status: 'succeeded', value: { text: 'audit' } });
      const out = await invokeProvider(fake, 'text', SAMPLES.text.request, CTX('audit-1'));
      expect(out.status).toBe('succeeded');
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(fake.log).toHaveLength(1);
      expect(fake.log[0]).toMatchObject({ providerId: 'fake-audit', capability: 'text', requestId: 'audit-1' });
      expect(fake.log[0].requestHash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(fake.log)).not.toMatch(/sk-|authorization|api[_-]?key|bearer/i);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('V14-12 — static inventory matches H-B03 scope; 0 migrated; exception scope/owner/expiry recorded', () => {
    const inv = JSON.parse(fs.readFileSync(path.join(DESIGN, 'VAL-14-STATIC-AUDIT-INVENTORY.json'), 'utf8'));
    const audit = fs.readFileSync(path.join(DESIGN, 'VAL-14-PROVIDER-CONTRACT-REVIEW.md'), 'utf8');
    expect(inv.counts).toEqual({ src_direct_modules: 8, script_direct_modules: 2, direct_modules: 10, specialized_paths: 1, migrated: 0 });
    expect(inv.direct_modules).toHaveLength(10);
    expect(inv.specialized_paths).toEqual(['src/ai/lipsync.ts']);
    expect(inv.not_a_call_site).toEqual(['src/server/system.ts']);
    for (const f of inv.direct_modules) {
      expect(fs.existsSync(path.join(ROOT, f)), f).toBe(true);
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8').toLowerCase()).toContain('dashscope');
    }
    const lipsync = fs.readFileSync(path.join(ROOT, 'src/ai/lipsync.ts'), 'utf8');
    expect(lipsync).not.toMatch(/fetch\s*\(/);
    expect(lipsync).toContain('LipSyncProvider');
    expect(fs.readFileSync(path.join(ROOT, 'src/server/system.ts'), 'utf8')).toContain('dashscope-key');
    for (const token of ['DeepSeek Harness', '2027-01-15 23:59', '0 migrated', 'exception', 'not']) expect(audit).toContain(token);
    expect(inv.exception).toEqual({ owner: 'DeepSeek Harness', expires_at: '2027-01-15T23:59:00+08:00', auto_renewal: false });
    expect(inv.migration_complete).toBe(false);
  });

  it('V14-13 — Node remains 20.19.5; no AI SDK/LiteLLM/gateway dependency in manifests/lock', () => {
    expect(process.version).toBe('v20.19.5');
    expect(process.env.NODE_ENV).toBe('test');
    for (const f of ['package.json', 'remotion/package.json', 'pnpm-lock.yaml']) {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      expect(text, f).not.toMatch(/@ai-sdk|litellm|vercel\/ai|openai\//i);
    }
    for (const p of ['@ai-sdk', 'litellm', 'openai']) {
      expect(fs.existsSync(path.join(ROOT, 'node_modules', p)), p).toBe(false);
    }
  });

  it('V14-14 — candidate domain/provider contract has no vendor HTTP/fetch/credential boundary leak', () => {
    const files = ['model.ts', 'store.ts', 'provider/contract.ts'].map((f) => path.join(SRC, f));
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/\bfetch\s*\(|WebSocket|https?:\/\/|dashscope|@ai-sdk|litellm|process\.env|\bapi[_A-Za-z]*key\b|\bAuthorization\b|\bBearer\b/i);
    }
    const fake = fs.readFileSync(path.join(SRC, 'provider/fake-provider.ts'), 'utf8');
    expect(fake).not.toMatch(/\bfetch\s*\(|WebSocket|https?:\/\/|process\.env|\bapi[_A-Za-z]*key\b|\bAuthorization\b/i);
  });

  it('V14-15 — explicit providerId selection; unsupported/unconfigured returns structured failure, no fallback', () => {
    const p1 = new ScriptedFakeProvider({ providerId: 'vendor-alpha' });
    const p2 = new ScriptedFakeProvider({ providerId: 'vendor-beta', capabilities: ['text'] });
    const directory = new ProviderDirectory([p1, p2], new Set(['vendor-alpha', 'vendor-beta']));
    const good = directory.select('vendor-alpha', 'text');
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.provider.providerId).toBe('vendor-alpha');
    const good2 = directory.select('vendor-alpha', 'text');
    expect(good2.ok).toBe(true);
    if (good2.ok) expect(good2.provider.providerId).toBe('vendor-alpha');
    const bad = directory.select('vendor-beta', 'vision');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('UNSUPPORTED');
    const missing = directory.select('not-there', 'text');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.delivery).toBe('not_sent');
    expect([...new Set([p1.providerId, p2.providerId])]).toEqual(['vendor-alpha', 'vendor-beta']);
  });

  it('V14-16 — case-count/coverage self-check: all 16 V14 IDs are present and none skipped', () => {
    const source = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
    const ids = [...source.matchAll(/\bit\('(V14-\d\d)\b/g)].map((m) => m[1]).sort();
    expect(ids).toEqual(Array.from({ length: 16 }, (_, i) => `V14-${String(i + 1).padStart(2, '0')}`));
    expect(ids).toHaveLength(16);
    expect(source).not.toMatch(/\.(skip|todo)\s*\(/);
    for (const token of ['TIMEOUT', 'CANCELED', 'pending', 'lookup']) expect(source).toContain(token);
    expect(CAPABILITIES).toHaveLength(5);
  });
});
