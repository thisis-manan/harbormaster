import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startFakeProviders } from './helpers/fake-providers';
import { startGateway, type Gateway } from './helpers/test-app';

let providers: Awaited<ReturnType<typeof startFakeProviders>>;
let gateway: Gateway;

beforeAll(async () => {
  providers = await startFakeProviders();
  gateway = await startGateway();
});
beforeEach(() => providers.reset());
afterAll(async () => {
  await gateway?.stop();
  await providers?.stop();
});

/** Joins the text pieces from a streamed response. */
function streamedText(raw: string): string {
  return raw
    .split('\n\n')
    .filter((event) => event.startsWith('data: {'))
    .map((event) => JSON.parse(event.slice('data: '.length)).choices?.[0].delta.content ?? '')
    .join('');
}

describe('answers', () => {
  it('uses OpenAI for the cheap model and records tokens and cost', async () => {
    const { id, key } = await gateway.createKey();

    const { body } = await gateway.chat(key, { model: 'cheap' }).expect(200);

    expect(body.model).toBe('gpt-4o-mini');
    expect(body.choices[0].message.content).toBe('Hello from OpenAI');
    expect(body.usage.total_tokens).toBe(1500);
    const [usage] = await gateway.usageFor(id);
    expect(usage).toMatchObject({ provider: 'openai', promptTokens: 1000, completionTokens: 500 });
    // 1000 x $0.15/M + 500 x $0.60/M
    expect(usage.costUsd).toBeCloseTo(0.00045, 8);
  });

  it('uses Anthropic for the strong model, with system text sent separately', async () => {
    const { id, key } = await gateway.createKey();

    const { body } = await gateway
      .chat(key, {
        model: 'strong',
        messages: [
          { role: 'system', content: 'Be brief' },
          { role: 'user', content: 'Hi' },
        ],
      })
      .expect(200);

    expect(body.choices[0]).toMatchObject({
      message: { content: 'Hello from Anthropic' },
      finish_reason: 'stop',
    });
    expect(providers.requests[0].body).toMatchObject({
      system: 'Be brief',
      messages: [{ role: 'user', content: 'Hi' }],
    });
    // 1000 x $4/M + 500 x $20/M
    expect((await gateway.usageFor(id))[0].costUsd).toBeCloseTo(0.014, 8);
  });

  it('blocks a model the key may not use, and audits it', async () => {
    const { id, key } = await gateway.createKey({ allowedModels: ['gpt-4o-mini'] });

    await gateway.chat(key, { model: 'strong' }).expect(403);

    expect(providers.requests).toHaveLength(0);
    expect((await gateway.auditFor(id))[0]).toMatchObject({ kind: 'chat', decision: 'blocked' });
  });
});

describe('fallback', () => {
  it('uses the other model when a provider is down', async () => {
    providers.openai = 'outage';
    const { id, key } = await gateway.createKey();

    const { body } = await gateway.chat(key, { model: 'cheap' }).expect(200);

    expect(body.choices[0].message.content).toBe('Hello from Anthropic');
    expect((await gateway.usageFor(id))[0]).toMatchObject({
      model: 'claude-opus-5-6',
      provider: 'anthropic',
    });
  });

  it('returns 502 when every provider is down', async () => {
    providers.openai = 'outage';
    providers.anthropic = 'outage';
    const { id, key } = await gateway.createKey();

    await gateway.chat(key).expect(502);

    expect((await gateway.usageFor(id))[0].status).toBe('error');
  });

  it('never falls back to a model the key may not use', async () => {
    providers.openai = 'outage';
    const { key } = await gateway.createKey({ allowedModels: ['gpt-4o-mini'] });

    await gateway.chat(key).expect(502);

    expect(providers.requests.every((request) => request.provider === 'openai')).toBe(true);
  });

  it('does not retry a bad request on another provider', async () => {
    providers.openai = 'bad-request';
    const { key } = await gateway.createKey();

    await gateway.chat(key).expect(400);

    expect(providers.requests).toHaveLength(1);
  });
});

describe('streaming', () => {
  it.each([
    { model: 'cheap', text: 'Hello from OpenAI' },
    { model: 'strong', text: 'Hello from Anthropic' },
  ])('streams the $model model and records its tokens', async ({ model, text }) => {
    const { id, key } = await gateway.createKey();

    const response = await gateway.chat(key, { model, stream: true }).expect(200);

    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(streamedText(response.text)).toBe(text);
    expect(response.text.trimEnd().endsWith('data: [DONE]')).toBe(true);
    expect((await gateway.usageFor(id))[0]).toMatchObject({
      streamed: true,
      status: 'ok',
      promptTokens: 1000,
      completionTokens: 500,
    });
  });

  it('falls back when a provider fails before the first chunk', async () => {
    providers.openai = 'outage';
    const { key } = await gateway.createKey();

    const response = await gateway.chat(key, { stream: true }).expect(200);

    expect(streamedText(response.text)).toBe('Hello from Anthropic');
  });

  it('records a disconnect that happens before the first chunk', async () => {
    providers.openai = 'hang';
    const { id, key } = await gateway.createKey();
    const pending = gateway.chat(key, { stream: true });
    pending.end(() => {});
    await vi.waitFor(() => expect(providers.requests).toHaveLength(1));

    pending.abort();

    expect((await gateway.auditFor(id))[0].reason).toBe('client disconnected');
    await vi.waitFor(() => expect(providers.cancelled).toBe(1));
  });

  it('cancels the provider call when the client disconnects', async () => {
    providers.openai = 'hang-after-first-chunk';
    const { id, key } = await gateway.createKey();
    const client = new AbortController();
    const response = await fetch(`${gateway.url}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'cheap',
        stream: true,
        messages: [{ role: 'user', content: 'Hi' }],
      }),
      signal: client.signal,
    });
    await response.body!.getReader().read();

    client.abort();

    await vi.waitFor(() => expect(providers.cancelled).toBe(1));
    expect((await gateway.usageFor(id))[0].status).toBe('error');
    expect((await gateway.auditFor(id))[0].reason).toBe('client disconnected');
    expect(providers.requests).toHaveLength(1); // no fallback call
  });
});
