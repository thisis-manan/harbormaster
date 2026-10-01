import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LlmProvider, LlmRequest, LlmResult, LlmStreamChunk } from './llm-provider';

@Injectable()
export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';

  constructor(private readonly config: ConfigService) {}

  complete(request: LlmRequest): Promise<LlmResult> {
    void request;
    void this.config.get<string>('anthropicApiKey');
    throw new NotImplementedException('Anthropic adapter is not implemented');
  }

  stream(request: LlmRequest): AsyncIterable<LlmStreamChunk> {
    void request;
    void this.config.get<string>('anthropicApiKey');
    throw new NotImplementedException('Anthropic streaming adapter is not implemented');
  }
}
