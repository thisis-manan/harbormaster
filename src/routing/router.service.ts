import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnthropicProvider } from './anthropic.provider';
import { GeminiProvider } from './gemini.provider';
import type { LlmProvider } from './llm-provider';
import { OpenAiProvider } from './openai.provider';

export interface RouteAttempt {
  model: string;
  provider: LlmProvider;
}

@Injectable()
export class RouterService {
  private readonly providers: LlmProvider[];

  constructor(
    private readonly config: ConfigService,
    openai: OpenAiProvider,
    anthropic: AnthropicProvider,
    gemini: GeminiProvider,
  ) {
    this.providers = [openai, anthropic, gemini];
  }

  resolveModel(requested: string): string {
    if (requested === 'cheap') {
      return this.config.getOrThrow<string>('cheapModel');
    }
    if (requested === 'strong') {
      return this.config.getOrThrow<string>('strongModel');
    }
    return requested;
  }

  plan(model: string): RouteAttempt[] {
    const cheap = this.config.getOrThrow<string>('cheapModel');
    const strong = this.config.getOrThrow<string>('strongModel');
    const fallback = model === strong ? cheap : strong;
    const models = model === fallback ? [model] : [model, fallback];
    return models.map((candidate) => ({
      model: candidate,
      provider: this.providerFor(candidate),
    }));
  }

  private providerFor(model: string): LlmProvider {
    const cheap = this.config.getOrThrow<string>('cheapModel');
    const strong = this.config.getOrThrow<string>('strongModel');
    if (model === cheap) {
      return this.providerByName(this.config.getOrThrow<string>('cheapProvider'));
    }
    if (model === strong) {
      return this.providerByName(this.config.getOrThrow<string>('strongProvider'));
    }
    throw new BadRequestException(`No provider configured for model '${model}'`);
  }

  private providerByName(name: string): LlmProvider {
    const found = this.providers.find((provider) => provider.name === name);
    if (!found) {
      throw new InternalServerErrorException(`Unknown provider '${name}'`);
    }
    return found;
  }
}
