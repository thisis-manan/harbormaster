import { BadRequestException, Injectable, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PolicyService } from '../auth/policy.service';
import type { ApiKey } from '../keys/api-key.entity';
import { UsageService } from '../usage/usage.service';
import { McpRpcDto } from './dto/mcp-rpc.dto';

@Injectable()
export class McpService {
  constructor(
    private readonly policy: PolicyService,
    private readonly usage: UsageService,
    private readonly config: ConfigService,
  ) {}

  async handle(apiKey: ApiKey, body: McpRpcDto) {
    switch (body.method) {
      case 'tools/list':
        return this.listTools(apiKey);
      case 'tools/call':
        return this.callTool(apiKey, body.params);
      default:
        throw new BadRequestException(`Unsupported MCP method '${body.method}'`);
    }
  }

  private listTools(apiKey: ApiKey) {
    return {
      tools: apiKey.allowedTools.map((name) => ({ name })),
    };
  }

  private async callTool(apiKey: ApiKey, params: Record<string, unknown> | undefined) {
    const name = typeof params?.name === 'string' ? params.name : '';
    if (!name) {
      throw new BadRequestException('tools/call requires params.name');
    }

    try {
      this.policy.assertToolAllowed(apiKey, name);
    } catch (err) {
      await this.usage.recordAudit({
        apiKeyId: apiKey.id,
        kind: 'tool_call',
        decision: 'blocked',
        toolName: name,
        reason: err instanceof Error ? err.message : 'blocked',
      });
      throw err;
    }

    await this.usage.recordAudit({
      apiKeyId: apiKey.id,
      kind: 'tool_call',
      decision: 'allowed',
      toolName: name,
      reason: null,
    });

    // Forward allowed calls with @modelcontextprotocol/sdk Client over MCP_UPSTREAM_URL.
    void this.config.get<string>('mcpUpstreamUrl');
    throw new NotImplementedException('MCP upstream forwarding is not implemented');
  }
}
