import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { CurrentApiKey } from '../auth/current-api-key.decorator';
import { RateLimitGuard } from '../auth/rate-limit.guard';
import type { ApiKey } from '../keys/api-key.entity';
import { McpRpcDto } from './dto/mcp-rpc.dto';
import { McpService } from './mcp.service';

@Controller('v1/mcp')
@UseGuards(ApiKeyGuard, RateLimitGuard)
export class McpController {
  constructor(private readonly mcp: McpService) {}

  @Post()
  @HttpCode(200)
  async handle(@Body() body: McpRpcDto, @CurrentApiKey() apiKey: ApiKey) {
    const result = await this.mcp.handle(apiKey, body);
    return { jsonrpc: '2.0' as const, id: body.id ?? null, result };
  }
}
