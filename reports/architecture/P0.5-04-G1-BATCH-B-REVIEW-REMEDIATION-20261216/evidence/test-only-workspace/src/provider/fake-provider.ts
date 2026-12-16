/**
 * VAL-14 test-only ScriptedFakeProvider. It never performs network I/O and reads no credentials.
 * Scripted outcomes are data, not a production provider/adapter.
 */
import { createHash } from 'node:crypto';
import type {
  AsrRequest, AsrValue, Capability, EmbeddingRequest, EmbeddingValue, Provider, ProviderCallContext, ProviderError, ProviderOutcome,
  ProviderUsage, TextRequest, TextValue, TtsRequest, TtsValue, VisionRequest, VisionValue,
} from './contract';

export type FakeOutcomeSpec<T = unknown> =
  | { status: 'succeeded'; value: T; usage?: ProviderUsage; providerRef?: string }
  | { status: 'failed'; error: ProviderError; usage?: ProviderUsage }
  | { status: 'pending'; providerRef: string; usage?: ProviderUsage };

export type FakeCallLog = {
  providerId: string;
  capability: Capability;
  requestId: string;
  requestHash: string;
};

function hashRequest(request: unknown): string {
  return createHash('sha256').update(JSON.stringify(request)).digest('hex');
}

export class ScriptedFakeProvider implements Provider {
  providerId: string;
  readonly supported = new Set<Capability>();
  readonly log: FakeCallLog[] = [];
  private scripts = new Map<Capability, FakeOutcomeSpec[]>();
  private lookupScripts = new Map<string, FakeOutcomeSpec>();
  private pending = new Map<string, { requestId: string; providerRef: string }>();
  lookup?: Provider['lookup'];

  constructor(options: { providerId?: string; lookup?: boolean; capabilities?: Capability[] } = {}) {
    this.providerId = options.providerId ?? 'fake-provider';
    this.supported = new Set(options.capabilities ?? ['text', 'tts', 'asr', 'embedding', 'vision']);
    if (options.lookup !== false) {
      this.lookup = async (ctx) => {
        const found = this.pending.get(ctx.providerRef ?? ctx.requestId) ?? this.pending.get(ctx.requestId);
        const spec = found ? this.lookupScripts.get(found.requestId) : undefined;
        if (!found || !spec) {
          return { status: 'failed', requestId: ctx.requestId, error: { code: 'INTERNAL', message: 'lookup has no known pending operation', retryable: false, delivery: 'unknown' } };
        }
        return this.materialize(spec, ctx.requestId);
      };
    }
  }

  supports(capability: Capability): boolean {
    return this.supported.has(capability);
  }

  pushOutcome(capability: Capability, spec: FakeOutcomeSpec): void {
    const q = this.scripts.get(capability) ?? [];
    q.push(spec);
    this.scripts.set(capability, q);
  }

  pushLookupOutcome(requestId: string, spec: FakeOutcomeSpec): void {
    this.lookupScripts.set(requestId, spec);
  }

  private materialize<T>(spec: FakeOutcomeSpec<T>, requestId: string): ProviderOutcome<T> {
    if (spec.status === 'succeeded') {
      return {
        status: 'succeeded', requestId, value: spec.value,
        ...(spec.usage !== undefined ? { usage: spec.usage } : {}),
        ...(spec.providerRef !== undefined ? { providerRef: spec.providerRef } : {}),
      };
    }
    if (spec.status === 'pending') {
      return { status: 'pending', requestId, providerRef: spec.providerRef, ...(spec.usage !== undefined ? { usage: spec.usage } : {}) };
    }
    return { status: 'failed', requestId, error: spec.error, ...(spec.usage !== undefined ? { usage: spec.usage } : {}) };
  }

  private async call<T>(cap: Capability, req: unknown, ctx: ProviderCallContext): Promise<ProviderOutcome<T>> {
    this.log.push({ providerId: this.providerId, capability: cap, requestId: ctx.requestId, requestHash: hashRequest(req) });
    if (ctx.signal?.aborted) {
      return { status: 'failed', requestId: ctx.requestId, error: { code: 'CANCELED', message: 'aborted before provider invocation', retryable: false, delivery: 'not_sent' } };
    }
    const queue = this.scripts.get(cap);
    const spec = queue?.shift();
    const outcome = spec
      ? (this.materialize(spec, ctx.requestId) as ProviderOutcome<T>)
      : ({ status: 'failed', requestId: ctx.requestId, error: { code: 'INTERNAL', message: `no scripted fake outcome for ${cap}`, retryable: false, delivery: 'not_sent' } } as ProviderOutcome<T>);
    if (outcome.status === 'pending') {
      this.pending.set(outcome.providerRef, { requestId: ctx.requestId, providerRef: outcome.providerRef });
      this.pending.set(ctx.requestId, { requestId: ctx.requestId, providerRef: outcome.providerRef });
    }
    return outcome;
  }

  async text(req: TextRequest, ctx: ProviderCallContext): Promise<ProviderOutcome<TextValue>> { return this.call('text', req, ctx); }
  async tts(req: TtsRequest, ctx: ProviderCallContext): Promise<ProviderOutcome<TtsValue>> { return this.call('tts', req, ctx); }
  async asr(req: AsrRequest, ctx: ProviderCallContext): Promise<ProviderOutcome<AsrValue>> { return this.call('asr', req, ctx); }
  async embedding(req: EmbeddingRequest, ctx: ProviderCallContext): Promise<ProviderOutcome<EmbeddingValue>> { return this.call('embedding', req, ctx); }
  async vision(req: VisionRequest, ctx: ProviderCallContext): Promise<ProviderOutcome<VisionValue>> { return this.call('vision', req, ctx); }
}
