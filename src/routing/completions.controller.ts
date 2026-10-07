import { Body, Controller, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { ApiKeyGuard } from '../auth/api-key.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { CurrentApiKey } from '../auth/current-api-key.decorator';
import { RateLimitGuard } from '../auth/rate-limit.guard';
import type { ApiKey } from '../keys/api-key.entity';
import { UsageInterceptor } from '../usage/usage.interceptor';
import { CompletionsService } from './completions.service';
import { ChatCompletionDto } from './dto/chat-completion.dto';
import { toChatCompletionChunk } from './openai-response';

@Controller('v1')
@UseGuards(ApiKeyGuard, RateLimitGuard)
@UseInterceptors(UsageInterceptor)
export class CompletionsController {
  constructor(private readonly completions: CompletionsService) {}

  @Post('chat/completions')
  async create(
    @Body() dto: ChatCompletionDto,
    @CurrentApiKey() apiKey: ApiKey,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    req.usageSnapshot = {
      model: dto.model,
      streamed: Boolean(dto.stream),
      kind: 'chat',
    };

    if (dto.stream) {
      await this.writeStream(res, dto, apiKey, req);
      return;
    }

    const outcome = await this.completions.complete(dto, apiKey);
    req.usageSnapshot = outcome.snapshot;
    res.status(200).json(outcome.body);
  }

  private async writeStream(
    res: Response,
    dto: ChatCompletionDto,
    apiKey: ApiKey,
    req: AuthenticatedRequest,
  ) {
    const iterator = this.completions.stream(dto, apiKey)[Symbol.asyncIterator]();
    const first = await iterator.next();

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const id = `chatcmpl_${randomUUID()}`;
    let model = dto.model;
    let provider: string | undefined;
    let promptTokens = 0;
    let completionTokens = 0;
    let next = first;

    try {
      while (!next.done) {
        const chunk = next.value;
        model = chunk.model ?? model;
        provider = chunk.provider ?? provider;
        promptTokens = chunk.promptTokens ?? promptTokens;
        completionTokens = chunk.completionTokens ?? completionTokens;
        res.write(`data: ${JSON.stringify(toChatCompletionChunk(id, model, chunk))}\n\n`);
        next = await iterator.next();
      }
      res.write('data: [DONE]\n\n');
      req.usageSnapshot = {
        model,
        provider,
        promptTokens,
        completionTokens,
        streamed: true,
        kind: 'chat',
        status: 'ok',
      };
    } catch (err) {
      req.usageSnapshot = {
        model,
        provider,
        promptTokens,
        completionTokens,
        streamed: true,
        kind: 'chat',
        status: 'error',
        reason: err instanceof Error ? err.message : 'stream failed',
      };
      res.write(`data: ${JSON.stringify({ error: { message: 'stream failed' } })}\n\n`);
    } finally {
      res.end();
    }
  }
}
