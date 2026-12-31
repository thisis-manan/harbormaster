import { Injectable, Logger } from '@nestjs/common';
import { PolicyService } from '../auth/policy.service';
import type { ApiKey } from '../keys/api-key.entity';
import { ChatCompletionDto } from './dto/chat-completion.dto';
import { ProviderError, type LlmRequest, type LlmResult, type LlmStreamChunk } from './llm-provider';
import { RouterService, type Route } from './router.service';

/** An answer, or a piece of one, plus the route that produced it. */
export type Routed<T> = T & { route: Route };

@Injectable()
export class CompletionsService {
  private readonly logger = new Logger(CompletionsService.name);

  constructor(
    private readonly router: RouterService,
    private readonly policy: PolicyService,
  ) {}

  /** Tries each route in order. Only a ProviderError moves on to the next one. */
  async complete(
    dto: ChatCompletionDto,
    apiKey: ApiKey,
    signal: AbortSignal,
  ): Promise<Routed<LlmResult>> {
    let lastError: unknown;
    for (const route of this.routesFor(dto, apiKey)) {
      try {
        const result = await route.provider.complete(toLlmRequest(dto, route.model, signal));
        return { ...result, route };
      } catch (err) {
        lastError = this.fallBackOrThrow(err);
      }
    }
    throw lastError;
  }

  /** Like complete(), but once any output has been sent it is too late to switch models. */
  async *stream(
    dto: ChatCompletionDto,
    apiKey: ApiKey,
    signal: AbortSignal,
  ): AsyncGenerator<Routed<LlmStreamChunk>> {
    let lastError: unknown;
    for (const route of this.routesFor(dto, apiKey)) {
      let started = false;
      try {
        for await (const chunk of route.provider.stream(toLlmRequest(dto, route.model, signal))) {
          started = true;
          yield { ...chunk, route };
        }
        return;
      } catch (err) {
        if (started) {
          throw err;
        }
        lastError = this.fallBackOrThrow(err);
      }
    }
    throw lastError;
  }

  private fallBackOrThrow(err: unknown): ProviderError {
    if (!(err instanceof ProviderError)) {
      throw err;
    }
    this.logger.warn(err.message);
    return err;
  }

  private routesFor(dto: ChatCompletionDto, apiKey: ApiKey): Route[] {
    const model = this.router.resolveModel(dto.model);
    this.policy.assertModelAllowed(apiKey, model);
    return this.router
      .routesFor(model)
      .filter((route) => apiKey.allowedModels.includes(route.model));
  }
}

function toLlmRequest(dto: ChatCompletionDto, model: string, signal: AbortSignal): LlmRequest {
  return {
    model,
    messages: dto.messages,
    temperature: dto.temperature,
    maxTokens: dto.max_tokens,
    signal,
  };
}
