import type { ConfigService } from '@nestjs/config';
import { afterEach, expect, it, vi } from 'vitest';
import { GeminiProvider } from '../src/routing/gemini.provider';
import type { LlmStreamChunk } from '../src/routing/llm-provider';

const provider = new GeminiProvider({ get: () => 'test-key' } as unknown as ConfigService);
const request = {
  model: 'gemini-3.5-flash-lite',
  messages: [{ role: 'user' as const, content: 'How many primes?' }],
  signal: new AbortController().signal,
};
// From a real reply: 2 visible tokens, and 1168 thinking tokens found only in the total.
const usage = { prompt_tokens: 23, completion_tokens: 2, total_tokens: 1193 };

afterEach(() => vi.restoreAllMocks());

it('calls Google and counts thinking tokens as output', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({ choices: [{ message: { content: '21' }, finish_reason: 'stop' }], usage }),
  );

  const result = await provider.complete(request);

  expect(String(fetch.mock.calls[0][0])).toContain('generativelanguage.googleapis.com');
  expect(result).toMatchObject({ content: '21', promptTokens: 23, completionTokens: 1170 });
});

it('counts thinking tokens when streaming', async () => {
  const event = { choices: [{ delta: { content: '21' }, finish_reason: 'stop' }], usage };
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`, {
      headers: { 'Content-Type': 'text/event-stream' },
    }),
  );

  const chunks: LlmStreamChunk[] = [];
  for await (const chunk of provider.stream(request)) chunks.push(chunk);

  expect(chunks[0].completionTokens).toBe(1170);
});
