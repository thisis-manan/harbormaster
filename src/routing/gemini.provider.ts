import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';
import { SDK_OPTIONS, type ProviderName } from './llm-provider';
import { OpenAiProvider } from './openai.provider';

/** Google serves Gemini through an OpenAI-compatible API, so only the URL and key differ. */
@Injectable()
export class GeminiProvider extends OpenAiProvider {
  readonly name: ProviderName = 'gemini';

  protected createClient(): OpenAI {
    return new OpenAI({
      ...SDK_OPTIONS,
      apiKey: this.requireKey('geminiApiKey'),
      baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    });
  }
}
