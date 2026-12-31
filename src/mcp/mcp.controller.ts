import {
  Controller,
  Get,
  MethodNotAllowedException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Response } from 'express';
import { ApiKeyGuard } from '../auth/api-key.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { CurrentApiKey } from '../auth/current-api-key.decorator';
import { RateLimitGuard } from '../auth/rate-limit.guard';
import type { ApiKey } from '../keys/api-key.entity';
import { McpService } from './mcp.service';

@Controller('v1/mcp')
export class McpController {
  constructor(private readonly mcp: McpService) {}

  /** The MCP SDK handles the protocol. Each request is independent, with no session to store. */
  @Post()
  @UseGuards(ApiKeyGuard, RateLimitGuard)
  async handle(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @CurrentApiKey() apiKey: ApiKey,
  ) {
    const server = this.mcp.createServer(apiKey);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** MCP clients try GET for server-pushed events. 405 is the standard "not supported" reply. */
  @Get()
  @UseGuards(ApiKeyGuard)
  noEventStream() {
    throw new MethodNotAllowedException();
  }
}
