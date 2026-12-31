import { BadGatewayException, BadRequestException } from '@nestjs/common';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  model: string;
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Aborted when the caller disconnects, so we stop paying for the answer. */
  signal: AbortSignal;
}

/** Finish reasons use OpenAI's names, because the gateway speaks OpenAI's format. */
export type FinishReason = 'stop' | 'length' | 'content_filter';

export interface LlmResult {
  content: string;
  promptTokens: number;
  completionTokens: number;
  finishReason: string;
}

/** One piece of a streamed answer. Token counts are running totals, not increments. */
export type LlmStreamChunk = Partial<LlmResult>;

export const PROVIDER_NAMES = ['openai', 'anthropic', 'gemini'] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

export interface LlmProvider {
  readonly name: ProviderName;
  complete(request: LlmRequest): Promise<LlmResult>;
  stream(request: LlmRequest): AsyncIterable<LlmStreamChunk>;
}

/** Shared SDK settings. One quick retry, then let the router try the other model. */
export const SDK_OPTIONS = { maxRetries: 1, timeout: 120_000 };

/** The provider failed, so another provider may still succeed. Sent to callers as a 502. */
export class ProviderError extends BadGatewayException {
  constructor(provider: ProviderName, detail: string) {
    super(`${provider} request failed: ${detail}`);
  }
}

const CALLER_MISTAKES = [400, 413, 422];

/**
 * Turns an SDK error into one the gateway understands:
 * - caller disconnected: returned unchanged, never retried
 * - the request itself is bad: 400, because every provider would reject it
 * - anything else (outage, rate limit, bad gateway key): ProviderError, which triggers fallback
 */
export function toGatewayError(provider: ProviderName, err: unknown, signal: AbortSignal): unknown {
  if (signal.aborted) {
    return err;
  }
  const { status, message } = err as { status?: number; message?: string };
  if (status && CALLER_MISTAKES.includes(status)) {
    return new BadRequestException(`${provider} rejected the request: ${message}`);
  }
  return new ProviderError(provider, status ? `status ${status}` : 'no response');
}
