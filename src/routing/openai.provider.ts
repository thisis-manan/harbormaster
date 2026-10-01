import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LlmProvider, LlmRequest, LlmResult, LlmStreamChunk } from './llm-provider';

@Injectable()
export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';

  constructor(private readonly config: ConfigService) {}

  complete(request: LlmRequest): Promise<LlmResult> {
    void request;
    void this.config.get<string>('openaiApiKey');
    throw new NotImplementedException('OpenAI adapter is not implemented');
  }

  stream(request: LlmRequest): AsyncIterable<LlmStreamChunk> {
    void request;
    void this.config.get<string>('openaiApiKey');
    throw new NotImplementedException('OpenAI streaming adapter is not implemented');
  }
}
