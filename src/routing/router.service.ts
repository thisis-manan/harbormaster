import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnthropicProvider } from './anthropic.provider';
import { GeminiProvider } from './gemini.provider';
import type { LlmProvider, ProviderName } from './llm-provider';
import { OpenAiProvider } from './openai.provider';

export interface Route {
  model: string;
  provider: LlmProvider;
}

/** The gateway serves two models, "cheap" and "strong". Each is the other's fallback. */
@Injectable()
export class RouterService {
  private readonly cheap: Route;
  private readonly strong: Route;

  constructor(
    config: ConfigService,
    openai: OpenAiProvider,
    anthropic: AnthropicProvider,
    gemini: GeminiProvider,
  ) {
    const providers: Record<ProviderName, LlmProvider> = { openai, anthropic, gemini };
    this.cheap = {
      model: config.getOrThrow<string>('cheapModel'),
      provider: providers[config.getOrThrow<ProviderName>('cheapProvider')],
    };
    this.strong = {
      model: config.getOrThrow<string>('strongModel'),
      provider: providers[config.getOrThrow<ProviderName>('strongProvider')],
    };
  }

  /** Callers may ask for "cheap" or "strong" instead of a specific model. */
  resolveModel(requested: string): string {
    if (requested === 'cheap') {
      return this.cheap.model;
    }
    if (requested === 'strong') {
      return this.strong.model;
    }
    return requested;
  }

  /** The routes to try for a model, in order. */
  routesFor(model: string): Route[] {
    if (model === this.cheap.model) {
      return [this.cheap, this.strong];
    }
    if (model === this.strong.model) {
      return [this.strong, this.cheap];
    }
    throw new BadRequestException(`No provider configured for model '${model}'`);
  }
}
