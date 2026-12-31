import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FakeBehaviour = 'ok' | 'outage' | 'bad-request' | 'hang' | 'hang-after-first-chunk';

/**
 * A local server that answers like OpenAI and Anthropic. The real SDKs talk to it,
 * so the tests cover real HTTP and streaming without API keys or cost.
 */
export async function startFakeProviders() {
  const fake = {
    openai: 'ok' as FakeBehaviour,
    anthropic: 'ok' as FakeBehaviour,
    requests: [] as { provider: 'openai' | 'anthropic'; body: any }[],
    cancelled: 0,
    reset() {
      fake.openai = 'ok';
      fake.anthropic = 'ok';
      fake.requests = [];
      fake.cancelled = 0;
    },
    stop: async () => {},
  };

  const server = createServer(async (req, res) => {
    const provider = req.url?.endsWith('/v1/messages') ? 'anthropic' : 'openai';
    const body = JSON.parse(await readBody(req));
    fake.requests.push({ provider, body });
    res.on('close', () => {
      if (!res.writableEnded) fake.cancelled += 1;
    });

    const behaviour = fake[provider];
    if (behaviour === 'hang') {
      return;
    }
    if (behaviour === 'outage' || behaviour === 'bad-request') {
      res.writeHead(behaviour === 'outage' ? 503 : 400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { type: 'fake', message: behaviour } }));
      return;
    }

    const answer = provider === 'openai' ? openAiAnswer : anthropicAnswer;
    if (body.stream) {
      sendEvents(res, answer.events, behaviour === 'hang-after-first-chunk');
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(answer.json));
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.OPENAI_BASE_URL = `${url}/v1`;
  process.env.ANTHROPIC_BASE_URL = url;

  fake.stop = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
  return fake;
}

const openAiAnswer = {
  json: {
    choices: [{ message: { content: 'Hello from OpenAI' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
  },
  events: [
    { choices: [{ delta: { content: 'Hello ' }, finish_reason: null }] },
    { choices: [{ delta: { content: 'from OpenAI' }, finish_reason: null }] },
    { choices: [{ delta: {}, finish_reason: 'stop' }] },
    { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 } },
  ],
};

const anthropicAnswer = {
  json: {
    content: [{ type: 'text', text: 'Hello from Anthropic' }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 1000, output_tokens: 500 },
  },
  events: [
    { type: 'message_start', message: { usage: { input_tokens: 1000, output_tokens: 1 } } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello ' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'from Anthropic' } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 500 } },
    { type: 'message_stop' },
  ],
};

function sendEvents(res: ServerResponse, events: object[], hangAfterFirst: boolean) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const event of hangAfterFirst ? events.slice(0, 1) : events) {
    const name = 'type' in event ? `event: ${event.type}\n` : '';
    res.write(`${name}data: ${JSON.stringify(event)}\n\n`);
  }
  if (!hangAfterFirst) {
    res.end();
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
}
