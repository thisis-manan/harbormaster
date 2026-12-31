import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { TokenBucketService } from '../src/auth/token-bucket.service';
import { RedisService } from '../src/redis/redis.module';
import { startFakeProviders } from './helpers/fake-providers';
import { startGateway, type Gateway } from './helpers/test-app';

let providers: Awaited<ReturnType<typeof startFakeProviders>>;
let gateway: Gateway;

beforeAll(async () => {
  providers = await startFakeProviders();
  gateway = await startGateway();
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await gateway?.stop();
  await providers?.stop();
});

it('rejects requests over the limit, says when to retry, and audits it', async () => {
  const { id, key } = await gateway.createKey({ rateLimitPerMinute: 2 });
  await gateway.chat(key).expect(200);
  await gateway.chat(key).expect(200);

  const response = await gateway.chat(key).expect(429);

  // 2 a minute means one new token every 30 seconds.
  const retryAfter = Number(response.headers['retry-after']);
  expect(retryAfter).toBeGreaterThan(20);
  expect(retryAfter).toBeLessThanOrEqual(30);
  expect(await gateway.auditFor(id)).toContainEqual(
    expect.objectContaining({ kind: 'rate_limit', decision: 'blocked' }),
  );
});

it('gives each key its own limit', async () => {
  const first = await gateway.createKey({ rateLimitPerMinute: 1 });
  const second = await gateway.createKey({ rateLimitPerMinute: 1 });
  await gateway.chat(first.key).expect(200);
  await gateway.chat(first.key).expect(429);

  await gateway.chat(second.key).expect(200);
});

it('never allows more than the limit when requests arrive together', async () => {
  const bucket = gateway.app.get(TokenBucketService);
  const id = randomUUID();

  const decisions = await Promise.all(Array.from({ length: 50 }, () => bucket.consume(id, 10)));

  expect(decisions.filter((decision) => decision.allowed)).toHaveLength(10);
});

it('refills over time', async () => {
  const bucket = gateway.app.get(TokenBucketService);
  const id = randomUUID();
  const limit = 600; // one token every 100ms
  await Promise.all(Array.from({ length: limit }, () => bucket.consume(id, limit)));

  await vi.waitFor(async () => expect((await bucket.consume(id, limit)).allowed).toBe(true));
});

it('fails closed when Redis is unavailable', async () => {
  const { key } = await gateway.createKey();
  vi.spyOn(gateway.app.get(RedisService).client, 'eval').mockRejectedValue(new Error('down'));

  await gateway.chat(key).expect(503);
});
