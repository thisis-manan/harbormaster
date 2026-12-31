import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import {
  ProviderError,
  SDK_OPTIONS,
  toGatewayError,
  type LlmProvider,
  type LlmRequest,
  type LlmResult,
  type LlmStreamChunk,
  type ProviderName,
} from './llm-provider';

@Injectable()
export class OpenAiProvider implements LlmProvider {
  readonly name: ProviderName = 'openai';

  constructor(protected readonly config: ConfigService) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const client = this.createClient();
    try {
      const response = await client.chat.completions.create(toParams(request), {
        signal: request.signal,
      });
      const choice = response.choices[0];
      return {
        content: choice?.message.content ?? '',
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: billedOutputTokens(response.usage) ?? 0,
        finishReason: choice?.finish_reason ?? 'stop',
      };
    } catch (err) {
      throw toGatewayError(this.name, err, request.signal);
    }
  }

  async *stream(request: LlmRequest): AsyncGenerator<LlmStreamChunk> {
    const client = this.createClient();
    try {
      const stream = await client.chat.completions.create(
        // Without include_usage, OpenAI does not report tokens for streams.
        { ...toParams(request), stream: true, stream_options: { include_usage: true } },
        { signal: request.signal },
      );
      for await (const event of stream) {
        const choice = event.choices[0];
        yield {
          content: choice?.delta.content ?? undefined,
          finishReason: choice?.finish_reason ?? undefined,
          promptTokens: event.usage?.prompt_tokens,
          completionTokens: billedOutputTokens(event.usage),
        };
      }
    } catch (err) {
      throw toGatewayError(this.name, err, request.signal);
    }
  }

  protected createClient(): OpenAI {
    return new OpenAI({ ...SDK_OPTIONS, apiKey: this.requireKey('openaiApiKey') });
  }

  protected requireKey(configKey: string): string {
    const apiKey = this.config.get<string>(configKey);
    if (!apiKey) {
      throw new ProviderError(this.name, 'API key is not configured');
    }
    return apiKey;
  }
}

/**
 * Gemini leaves thinking tokens out of completion_tokens but still charges for them.
 * They are in total_tokens, so everything that is not prompt counts as output.
 */
function billedOutputTokens(usage?: OpenAI.CompletionUsage | null): number | undefined {
  return usage ? usage.total_tokens - usage.prompt_tokens : undefined;
}

function toParams(request: LlmRequest) {
  return {
    model: request.model,
    messages: request.messages,
    temperature: request.temperature,
    max_completion_tokens: request.maxTokens,
  };
}
