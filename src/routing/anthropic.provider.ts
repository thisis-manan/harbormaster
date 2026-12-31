import Anthropic from '@anthropic-ai/sdk';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ProviderError,
  SDK_OPTIONS,
  toGatewayError,
  type FinishReason,
  type LlmProvider,
  type LlmRequest,
  type LlmResult,
  type LlmStreamChunk,
} from './llm-provider';

/** Anthropic requires a limit on every request. OpenAI does not, so callers may omit it. */
const DEFAULT_MAX_TOKENS = 16_000;

@Injectable()
export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';

  constructor(private readonly config: ConfigService) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const client = this.createClient();
    try {
      const message = await client.messages.create(toParams(request), { signal: request.signal });
      return {
        content: message.content.map((block) => (block.type === 'text' ? block.text : '')).join(''),
        promptTokens: message.usage.input_tokens,
        completionTokens: message.usage.output_tokens,
        finishReason: toFinishReason(message.stop_reason),
      };
    } catch (err) {
      throw toGatewayError(this.name, err, request.signal);
    }
  }

  async *stream(request: LlmRequest): AsyncGenerator<LlmStreamChunk> {
    const client = this.createClient();
    try {
      const stream = await client.messages.create(
        { ...toParams(request), stream: true },
        { signal: request.signal },
      );
      for await (const event of stream) {
        if (event.type === 'message_start') {
          yield { promptTokens: event.message.usage.input_tokens };
        } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield { content: event.delta.text };
        } else if (event.type === 'message_delta') {
          yield {
            completionTokens: event.usage.output_tokens,
            finishReason: toFinishReason(event.delta.stop_reason),
          };
        }
      }
    } catch (err) {
      throw toGatewayError(this.name, err, request.signal);
    }
  }

  private createClient(): Anthropic {
    const apiKey = this.config.get<string>('anthropicApiKey');
    if (!apiKey) {
      throw new ProviderError(this.name, 'API key is not configured');
    }
    return new Anthropic({ ...SDK_OPTIONS, apiKey });
  }
}

/** Anthropic takes system text separately from the messages, and no longer accepts temperature. */
function toParams(request: LlmRequest) {
  const system = request.messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n');
  const messages: Anthropic.MessageParam[] = request.messages
    .filter((message) => message.role !== 'system')
    .map(({ role, content }) => ({ role, content }));

  return {
    model: request.model,
    system: system || undefined,
    messages,
    max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
  };
}

function toFinishReason(stopReason: string | null): FinishReason {
  switch (stopReason) {
    case 'max_tokens':
    case 'model_context_window_exceeded':
      return 'length';
    case 'refusal':
      return 'content_filter';
    default:
      return 'stop';
  }
}
