import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { RedisService } from '../src/redis/redis.module';
import { startGateway, type Gateway } from './helpers/test-app';

let gateway: Gateway;

beforeAll(async () => {
  gateway = await startGateway();
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => gateway?.stop());

it('is ok when Postgres and Redis answer', async () => {
  const { body } = await request(gateway.url).get('/health').expect(200);
  expect(body).toEqual({ status: 'ok', database: 'up', redis: 'up' });
});

it('returns 503 and names the service that is down', async () => {
  vi.spyOn(gateway.app.get(RedisService).client, 'ping').mockRejectedValue(new Error('down'));
  const { body } = await request(gateway.url).get('/health').expect(503);
  expect(body).toEqual({ status: 'unavailable', database: 'up', redis: 'down' });
});

it('treats a database that never answers as down', async () => {
  vi.spyOn(gateway.app.get(DataSource), 'query').mockReturnValue(new Promise(() => {}));
  const { body } = await request(gateway.url).get('/health').expect(503);
  expect(body).toMatchObject({ database: 'down', redis: 'up' });
});
