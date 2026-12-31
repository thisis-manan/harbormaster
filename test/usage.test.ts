import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startFakeProviders } from './helpers/fake-providers';
import { ADMIN, startGateway, type Gateway } from './helpers/test-app';

let providers: Awaited<ReturnType<typeof startFakeProviders>>;
let gateway: Gateway;

beforeAll(async () => {
  providers = await startFakeProviders();
  gateway = await startGateway();
});
afterAll(async () => {
  await gateway?.stop();
  await providers?.stop();
});

const getUsage = (query = '') =>
  request(gateway.url).get(`/v1/usage${query}`).set('Authorization', ADMIN);

it('adds up requests, tokens and cost per key and model', async () => {
  const { id, key } = await gateway.createKey({ name: 'reporting' });
  await gateway.chat(key).expect(200);
  await gateway.chat(key).expect(200);
  await gateway.usageFor(id, 2);

  const { body } = await getUsage().expect(200);

  const mine = body.usage.filter((row: { apiKeyId: string }) => row.apiKeyId === id);
  expect(mine).toEqual([
    {
      apiKeyId: id,
      name: 'reporting',
      model: 'gpt-4o-mini',
      requests: 2,
      promptTokens: 2000,
      completionTokens: 1000,
      costUsd: expect.closeTo(0.0009, 8),
      unpricedRequests: 0,
    },
  ]);
});

it('only counts the requested month', async () => {
  const { body } = await getUsage('?month=2020-01').expect(200);
  expect(body).toEqual({ month: '2020-01', usage: [] });
});

it('rejects a bad month and a missing admin token', async () => {
  await getUsage('?month=2027-13').expect(400);
  await request(gateway.url).get('/v1/usage').expect(401);
});
