import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PolicyService } from '../auth/policy.service';
import type { UsageSnapshot } from '../auth/authenticated-request';
import type { ApiKey } from '../keys/api-key.entity';
import { ChatCompletionDto } from './dto/chat-completion.dto';
import { ProviderError, type LlmRequest, type LlmStreamChunk } from './llm-provider';
import { toChatCompletion } from './openai-response';
import { RouterService } from './router.service';

export interface CompletionOutcome {
  body: ReturnType<typeof toChatCompletion>;
  snapshot: UsageSnapshot;
}

@Injectable()
export class CompletionsService {
  constructor(
    private readonly router: RouterService,
    private readonly policy: PolicyService,
  ) {}

  async complete(dto: ChatCompletionDto, apiKey: ApiKey): Promise<CompletionOutcome> {
    const attempts = this.attemptsFor(dto, apiKey);
    let lastError: ProviderError | undefined;

    for (const attempt of attempts) {
      try {
        const result = await attempt.provider.complete(toLlmRequest(dto, attempt.model));
        return {
          body: toChatCompletion(result),
          snapshot: {
            model: result.model,
            provider: attempt.provider.name,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            streamed: false,
            kind: 'chat',
            status: 'ok',
          },
        };
      } catch (err) {
        if (!(err instanceof ProviderError)) {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError ?? new ServiceUnavailableException('No provider available');
  }

  async *stream(dto: ChatCompletionDto, apiKey: ApiKey): AsyncGenerator<LlmStreamChunk> {
    const attempts = this.attemptsFor(dto, apiKey);
    let lastError: ProviderError | undefined;

    for (const attempt of attempts) {
      let started = false;
      try {
        for await (const chunk of attempt.provider.stream(toLlmRequest(dto, attempt.model))) {
          started = true;
          yield { ...chunk, model: chunk.model ?? attempt.model, provider: attempt.provider.name };
        }
        return;
      } catch (err) {
        if (started || !(err instanceof ProviderError)) {
          throw err;
        }
        lastError = err;
      }
    }

    throw lastError ?? new ServiceUnavailableException('No provider available');
  }

  private attemptsFor(dto: ChatCompletionDto, apiKey: ApiKey) {
    const model = this.router.resolveModel(dto.model);
    this.policy.assertModelAllowed(apiKey, model);
    return this.router.plan(model).filter((attempt) => apiKey.allowedModels.includes(attempt.model));
  }
}

function toLlmRequest(dto: ChatCompletionDto, model: string): LlmRequest {
  return {
    model,
    messages: dto.messages,
    temperature: dto.temperature,
    maxTokens: dto.max_tokens,
  };
}
