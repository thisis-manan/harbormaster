import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ApiKey } from '../src/keys/api-key.entity';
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

it('requires the admin token to manage keys', async () => {
  await request(gateway.url).get('/v1/keys').expect(401);
  await request(gateway.url).get('/v1/keys').set('Authorization', 'Bearer wrong').expect(401);
});

it('stores only a hash of the key', async () => {
  const { id, key } = await gateway.createKey();

  const stored = await gateway.app.get(DataSource).getRepository(ApiKey).findOneByOrFail({ id });

  expect(JSON.stringify(stored)).not.toContain(key);
  expect(stored.keyHash).toMatch(/^[0-9a-f]{64}$/);
});

it('rejects missing, unknown and revoked keys', async () => {
  const { id, key } = await gateway.createKey();
  await request(gateway.url).post('/v1/chat/completions').send({}).expect(401);
  await gateway.chat('hm_unknown').expect(401);
  await gateway.chat(key).expect(200);

  await request(gateway.url).post(`/v1/keys/${id}/revoke`).set('Authorization', ADMIN).expect(200);

  await gateway.chat(key).expect(401);
});
