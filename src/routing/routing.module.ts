import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsageModule } from '../usage/usage.module';
import { AnthropicProvider } from './anthropic.provider';
import { CompletionsController } from './completions.controller';
import { CompletionsService } from './completions.service';
import { GeminiProvider } from './gemini.provider';
import { OpenAiProvider } from './openai.provider';
import { RouterService } from './router.service';

@Module({
  imports: [AuthModule, UsageModule],
  controllers: [CompletionsController],
  providers: [OpenAiProvider, AnthropicProvider, GeminiProvider, RouterService, CompletionsService],
  exports: [RouterService],
})
export class RoutingModule {}
