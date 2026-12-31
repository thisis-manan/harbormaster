import { Body, Controller, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { once } from 'node:events';
import { ApiKeyGuard } from '../auth/api-key.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { BudgetGuard } from '../auth/budget.guard';
import { CurrentApiKey } from '../auth/current-api-key.decorator';
import { RateLimitGuard } from '../auth/rate-limit.guard';
import type { ApiKey } from '../keys/api-key.entity';
import { UsageInterceptor } from '../usage/usage.interceptor';
import { CompletionsService } from './completions.service';
import { ChatCompletionDto } from './dto/chat-completion.dto';
import { newCompletionId, toChatCompletion, toChatCompletionChunk } from './openai-response';

@Controller('v1')
@UseGuards(ApiKeyGuard, RateLimitGuard, BudgetGuard)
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
    // UsageInterceptor saves this snapshot when the request ends.
    req.usageSnapshot = { model: dto.model, streamed: Boolean(dto.stream) };

    const disconnect = new AbortController();
    res.on('close', () => disconnect.abort());

    try {
      if (dto.stream) {
        await this.sendStream(dto, apiKey, req, res, disconnect.signal);
      } else {
        await this.sendJson(dto, apiKey, req, res, disconnect.signal);
      }
    } catch (err) {
      if (!disconnect.signal.aborted) {
        throw err;
      }
      // Nobody is left to answer, so this is worth recording but is not a server error.
      req.usageSnapshot.status = 'error';
      req.usageSnapshot.reason = 'client disconnected';
    }
  }

  private async sendJson(
    dto: ChatCompletionDto,
    apiKey: ApiKey,
    req: AuthenticatedRequest,
    res: Response,
    signal: AbortSignal,
  ) {
    const { route, ...result } = await this.completions.complete(dto, apiKey, signal);
    req.usageSnapshot = {
      model: route.model,
      provider: route.provider.name,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      streamed: false,
    };
    res.status(200).json(toChatCompletion(route.model, result));
  }

  private async sendStream(
    dto: ChatCompletionDto,
    apiKey: ApiKey,
    req: AuthenticatedRequest,
    res: Response,
    signal: AbortSignal,
  ) {
    const usage = req.usageSnapshot!;
    const chunks = this.completions.stream(dto, apiKey, signal);

    // Wait for the first chunk before sending headers, so an early failure
    // can still be reported with a real HTTP status code.
    let next = await chunks.next();
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const id = newCompletionId();
    try {
      while (!next.done) {
        const { route, ...chunk } = next.value;
        usage.model = route.model;
        usage.provider = route.provider.name;
        usage.promptTokens = chunk.promptTokens ?? usage.promptTokens;
        usage.completionTokens = chunk.completionTokens ?? usage.completionTokens;
        if (chunk.content || chunk.finishReason) {
          await writeEvent(res, toChatCompletionChunk(id, route.model, chunk), signal);
        }
        next = await chunks.next();
      }
      // The SDKs end a cancelled stream quietly instead of throwing.
      signal.throwIfAborted();
      res.write('data: [DONE]\n\n');
    } catch (err) {
      if (signal.aborted) {
        throw err;
      }
      // Headers are already sent, so report the error inside the stream.
      usage.status = 'error';
      usage.reason = err instanceof Error ? err.message : 'stream failed';
      res.write(`data: ${JSON.stringify({ error: { message: 'stream failed' } })}\n\n`);
    } finally {
      res.end();
    }
  }
}

/** Writes one server-sent event, pausing while a slow client catches up. */
async function writeEvent(res: Response, data: object, signal: AbortSignal): Promise<void> {
  const hasRoom = res.write(`data: ${JSON.stringify(data)}\n\n`);
  if (!hasRoom) {
    await once(res, 'drain', { signal });
  }
}
