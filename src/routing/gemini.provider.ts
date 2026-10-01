import { Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LlmProvider, LlmRequest, LlmResult, LlmStreamChunk } from './llm-provider';

@Injectable()
export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  constructor(private readonly config: ConfigService) {}

  complete(request: LlmRequest): Promise<LlmResult> {
    void request;
    void this.config.get<string>('geminiApiKey');
    throw new NotImplementedException('Gemini adapter is not implemented');
  }

  stream(request: LlmRequest): AsyncIterable<LlmStreamChunk> {
    void request;
    void this.config.get<string>('geminiApiKey');
    throw new NotImplementedException('Gemini streaming adapter is not implemented');
  }
}
