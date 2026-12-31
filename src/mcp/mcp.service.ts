import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
  type CallToolRequest,
} from '@modelcontextprotocol/sdk/types.js';
import { PolicyService } from '../auth/policy.service';
import type { ApiKey } from '../keys/api-key.entity';
import { UsageService } from '../usage/usage.service';

const GATEWAY_INFO = { name: 'harbormaster', version: '1.0.0' };

/** Sits between an agent and the real MCP server, and only lets allowed tools through. */
@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);

  constructor(
    private readonly policy: PolicyService,
    private readonly usage: UsageService,
    private readonly config: ConfigService,
  ) {}

  /** Builds an MCP server for one request, limited to what this API key may use. */
  createServer(apiKey: ApiKey): Server {
    const server = new Server(GATEWAY_INFO, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, () => this.listTools(apiKey));
    server.setRequestHandler(CallToolRequestSchema, (request) =>
      this.callTool(apiKey, request.params),
    );
    return server;
  }

  private async listTools(apiKey: ApiKey) {
    const tools = await this.withUpstream(async (upstream) => {
      const found = [];
      let cursor: string | undefined;
      do {
        const page = await upstream.listTools({ cursor });
        found.push(...page.tools);
        cursor = page.nextCursor;
      } while (cursor);
      return found;
    });
    return { tools: tools.filter((tool) => apiKey.allowedTools.includes(tool.name)) };
  }

  private async callTool(apiKey: ApiKey, params: CallToolRequest['params']) {
    const audit = { apiKeyId: apiKey.id, kind: 'tool_call' as const, toolName: params.name };

    try {
      this.policy.assertToolAllowed(apiKey, params.name);
    } catch (err) {
      const reason = messageOf(err);
      await this.usage.recordAudit({ ...audit, decision: 'blocked', reason });
      throw new McpError(ErrorCode.InvalidRequest, reason);
    }

    // Save the audit entry first: a tool call must never happen without a record of it.
    await this.usage.recordAudit({ ...audit, decision: 'allowed' });
    try {
      return await this.withUpstream((upstream) =>
        upstream.callTool({ name: params.name, arguments: params.arguments }),
      );
    } catch (err) {
      await this.usage.recordAudit({ ...audit, decision: 'error', reason: messageOf(err) });
      throw err;
    }
  }

  /** Opens a connection to the real MCP server, uses it once and closes it. */
  private async withUpstream<T>(use: (upstream: Client) => Promise<T>): Promise<T> {
    const url = this.config.get<string>('mcpUpstreamUrl');
    if (!url) {
      throw new McpError(ErrorCode.InternalError, 'MCP_UPSTREAM_URL is not configured');
    }

    const upstream = new Client(GATEWAY_INFO);
    try {
      await upstream.connect(new StreamableHTTPClientTransport(new URL(url)));
      return await use(upstream);
    } catch (err) {
      if (err instanceof McpError) {
        throw err;
      }
      this.logger.error(`MCP upstream failed: ${messageOf(err)}`);
      throw new McpError(ErrorCode.InternalError, 'MCP upstream is unavailable');
    } finally {
      await upstream.close();
    }
  }
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
