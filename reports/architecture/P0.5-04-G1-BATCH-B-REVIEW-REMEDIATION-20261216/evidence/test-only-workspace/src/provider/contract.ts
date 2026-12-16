/**
 * MAICUT P0.5-04 G1 — Batch B VAL-14 test-only Provider contract.
 * Vendor-neutral, in-memory contract only. No SDK, network, credentials or production adapter.
 */
import type { ArtifactRef } from '../model';

export const CAPABILITIES = ['text', 'tts', 'asr', 'embedding', 'vision'] as const;
export type Capability = (typeof CAPABILITIES)[number];
export type RequestId = string;
export type ProviderCallContext = { requestId: RequestId; timeoutMs: number; signal?: AbortSignal };

export const PROVIDER_ERROR_CODES = [
  'INVALID_REQUEST',
  'UNSUPPORTED',
  'AUTH',
  'QUOTA',
  'RATE_LIMITED',
  'PROVIDER_REJECTED',
  'TRANSIENT',
  'TIMEOUT',
  'CANCELED',
  'INTERNAL',
] as const;
export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number];

export type ProviderError = {
  code: ProviderErrorCode;
  message: string;
  retryable: boolean;
  delivery: 'not_sent' | 'maybe_sent' | 'unknown' | 'completed';
  providerRef?: string;
};
export type ProviderUsageUnit = 'tokens' | 'characters' | 'seconds' | 'images' | 'requests' | 'other';
export type ProviderUsage = {
  unit: ProviderUsageUnit;
  inputUnits?: number;
  outputUnits?: number;
  costUsd?: number;
  source?: 'provider' | 'estimated' | 'unknown';
};
export type ProviderOutcome<T> =
  | { status: 'succeeded'; requestId: RequestId; value: T; usage?: ProviderUsage; providerRef?: string }
  | { status: 'pending'; requestId: RequestId; providerRef: string; usage?: ProviderUsage }
  | { status: 'failed'; requestId: RequestId; error: ProviderError; usage?: ProviderUsage };

export type TextMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type TextRequest = { messages: TextMessage[]; modelHint?: string; responseFormat?: 'text' | 'json' };
export type TextValue = { text: string; json?: unknown };
export type TtsRequest = { text: string; voice?: string; format?: 'mp3' | 'wav' };
export type TtsValue = { audio: ArtifactRef; durationSec?: number };
export type InMemoryAudio = { kind: 'in-memory'; base64: string; mime?: string };
export type AsrRequest = { audio: ArtifactRef | InMemoryAudio; language?: string; timestamps?: boolean };
export type AsrSegment = { startSec: number; endSec: number; text: string };
export type WordTiming = { word: string; startSec: number; endSec: number };
export type AsrValue = { text: string; segments?: AsrSegment[]; words?: WordTiming[] };
export type EmbeddingRequest = { texts: string[]; dimensions?: number };
export type EmbeddingValue = { vectors: number[][] };
export type VisionOperation = 'analyze-image' | 'image-to-video' | 'lipsync' | 'video-retalk';
export type VisionRequest = { operation: VisionOperation; inputRefs: ArtifactRef[]; prompt?: string; durationSec?: number };
export type VisionValue = { artifacts: ArtifactRef[]; metrics?: Record<string, number | string> };

export type Provider = {
  providerId: string;
  supports(c: Capability): boolean;
  text?: (req: TextRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<TextValue>>;
  tts?: (req: TtsRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<TtsValue>>;
  asr?: (req: AsrRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<AsrValue>>;
  embedding?: (req: EmbeddingRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<EmbeddingValue>>;
  vision?: (req: VisionRequest, ctx: ProviderCallContext) => Promise<ProviderOutcome<VisionValue>>;
  lookup?: (ctx: { requestId: RequestId; providerRef?: string; timeoutMs: number }) => Promise<ProviderOutcome<unknown>>;
};

export type SuccessValueMap = {
  text: TextValue;
  tts: TtsValue;
  asr: AsrValue;
  embedding: EmbeddingValue;
  vision: VisionValue;
};

export function providerFailure(
  requestId: RequestId,
  code: ProviderErrorCode,
  message: string,
  delivery: ProviderError['delivery'] = 'unknown',
  retryable = false,
): ProviderOutcome<never> {
  return { status: 'failed', requestId, error: { code, message, retryable, delivery } };
}

export function validateCapabilityRequest(capability: Capability, request: unknown): boolean {
  if (!CAPABILITIES.includes(capability)) return false;
  if (typeof request !== 'object' || request === null || Array.isArray(request)) return false;
  const r = request as Record<string, unknown>;
  switch (capability) {
    case 'text': {
      if (!Array.isArray(r.messages) || r.messages.length === 0) return false;
      return r.messages.every(
        (m) =>
          typeof m === 'object' && m !== null &&
          ['system', 'user', 'assistant'].includes((m as Record<string, unknown>).role as string) &&
          typeof (m as Record<string, unknown>).content === 'string' &&
          ((m as Record<string, unknown>).content as string).length > 0,
      );
    }
    case 'tts':
      return typeof r.text === 'string' && r.text.length > 0;
    case 'asr': {
      const a = r.audio;
      if (typeof a !== 'object' || a === null) return false;
      const ao = a as Record<string, unknown>;
      return (
        (typeof ao.sha256 === 'string' && typeof ao.artifactId === 'string') ||
        (ao.kind === 'in-memory' && typeof ao.base64 === 'string')
      );
    }
    case 'embedding':
      return Array.isArray(r.texts) && r.texts.length > 0 && r.texts.every((t) => typeof t === 'string' && t.length > 0);
    case 'vision':
      return (
        ['analyze-image', 'image-to-video', 'lipsync', 'video-retalk'].includes(r.operation as string) &&
        Array.isArray(r.inputRefs) && r.inputRefs.length > 0
      );
  }
}

function providerFn(provider: Provider, capability: Capability): ((req: unknown, ctx: ProviderCallContext) => Promise<ProviderOutcome<unknown>>) | undefined {
  return provider[capability] as ((req: unknown, ctx: ProviderCallContext) => Promise<ProviderOutcome<unknown>>) | undefined;
}

/**
 * One normalized entry to all five provider capability methods.
 * Validates before invocation and verifies requestId echo; no retries are performed here.
 */
export async function invokeProvider(
  provider: Provider,
  capability: Capability,
  request: unknown,
  ctx: ProviderCallContext,
): Promise<ProviderOutcome<unknown>> {
  if (!CAPABILITIES.includes(capability)) return providerFailure(ctx.requestId, 'UNSUPPORTED', `unknown capability: ${String(capability)}`, 'not_sent');
  if (!validateCapabilityRequest(capability, request)) {
    return providerFailure(ctx.requestId, 'INVALID_REQUEST', 'malformed capability request', 'not_sent');
  }
  if (!provider.supports(capability)) return providerFailure(ctx.requestId, 'UNSUPPORTED', `provider does not support ${capability}`, 'not_sent');
  const fn = providerFn(provider, capability);
  if (!fn) return providerFailure(ctx.requestId, 'UNSUPPORTED', `provider method missing for ${capability}`, 'not_sent');
  let outcome: ProviderOutcome<unknown>;
  try {
    outcome = await fn.call(provider, request, ctx);
  } catch (e) {
    return providerFailure(ctx.requestId, 'INTERNAL', `uncaught provider method error: ${String(e)}`, 'unknown');
  }
  if (outcome.requestId !== ctx.requestId) {
    return providerFailure(ctx.requestId, 'INTERNAL', 'provider did not echo requestId unchanged', 'unknown');
  }
  return outcome;
}

/** Candidate configured-provider selection. Missing/unconfigured provider is a structured failure, never fallback. */
export class ProviderDirectory {
  private byId = new Map<string, Provider>();
  constructor(providers: Provider[], private configured: Set<string>) {
    for (const p of providers) this.byId.set(p.providerId, p);
  }
  select(providerId: string, capability: Capability): { ok: true; provider: Provider } | { ok: false; error: ProviderError } {
    const p = this.byId.get(providerId);
    if (!p || !this.configured.has(providerId) || !p.supports(capability)) {
      return {
        ok: false,
        error: {
          code: 'UNSUPPORTED',
          message: `provider ${providerId} is unavailable for ${capability}`,
          retryable: false,
          delivery: 'not_sent',
        },
      };
    }
    return { ok: true, provider: p };
  }
}
