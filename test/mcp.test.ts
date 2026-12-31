import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { startGateway, type Gateway } from './helpers/test-app';

let upstream: Server;
let toolCalls: string[];
let gateway: Gateway;
let agent: Client;

/** A real MCP server with one safe tool and one dangerous one. */
async function startToolServer(): Promise<Server> {
  const server = createServer(async (req, res) => {
    const mcp = new McpServer({ name: 'tools', version: '1.0.0' });
    for (const name of ['get_weather', 'delete_files']) {
      mcp.registerTool(name, { description: name }, () => {
        toolCalls.push(name);
        return { content: [{ type: 'text', text: `${name} ran` }] };
      });
    }
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => void mcp.close());
    await mcp.connect(transport);
    await transport.handleRequest(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

async function connectAgent(key: string): Promise<Client> {
  const client = new Client({ name: 'agent', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${gateway.url}/v1/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    }),
  );
  return client;
}

beforeAll(async () => {
  upstream = await startToolServer();
  const { port } = upstream.address() as AddressInfo;
  process.env.MCP_UPSTREAM_URL = `http://127.0.0.1:${port}/mcp`;
  gateway = await startGateway();
});
beforeEach(() => {
  toolCalls = [];
});
afterEach(() => agent?.close());
afterAll(async () => {
  await gateway?.stop();
  upstream?.closeAllConnections();
  upstream?.close();
});

it('lists only the tools the key may use', async () => {
  const { key } = await gateway.createKey({ allowedTools: ['get_weather'] });
  agent = await connectAgent(key);

  const { tools } = await agent.listTools();

  expect(tools.map((tool) => tool.name)).toEqual(['get_weather']);
});

it('forwards an allowed call and audits it', async () => {
  const { id, key } = await gateway.createKey({ allowedTools: ['get_weather'] });
  agent = await connectAgent(key);

  const result = await agent.callTool({ name: 'get_weather' });

  expect(result.content).toEqual([{ type: 'text', text: 'get_weather ran' }]);
  expect(await gateway.auditFor(id)).toMatchObject([
    { kind: 'tool_call', decision: 'allowed', toolName: 'get_weather' },
  ]);
});

it('blocks a tool the key may not use before it reaches the tool server', async () => {
  const { id, key } = await gateway.createKey({ allowedTools: ['get_weather'] });
  agent = await connectAgent(key);

  await expect(agent.callTool({ name: 'delete_files' })).rejects.toThrow('not allowed');

  expect(toolCalls).toEqual([]);
  expect(await gateway.auditFor(id)).toMatchObject([
    { kind: 'tool_call', decision: 'blocked', toolName: 'delete_files' },
  ]);
});

it('requires a valid key', async () => {
  await expect(connectAgent('hm_unknown')).rejects.toThrow();
});
