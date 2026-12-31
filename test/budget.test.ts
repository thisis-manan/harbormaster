import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { OpenAiProvider } from '../src/routing/openai.provider';
import { RouterService } from '../src/routing/router.service';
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

// Each request to the fake cheap model costs $0.00045.
it('blocks a key that has spent its monthly budget, and audits it', async () => {
  const { id, key, monthlyBudgetUsd } = await gateway.createKey({ monthlyBudgetUsd: 0.0008 });
  expect(monthlyBudgetUsd).toBe(0.0008);
  await gateway.chat(key).expect(200);
  await gateway.usageFor(id, 1);
  await gateway.chat(key).expect(200);
  await gateway.usageFor(id, 2);
  providers.reset();

  await gateway.chat(key).expect(402);

  expect(providers.requests).toHaveLength(0);
  expect(await gateway.auditFor(id)).toContainEqual(
    expect.objectContaining({ kind: 'budget', decision: 'blocked' }),
  );
});

it('starts again the next month', async () => {
  const { id, key } = await gateway.createKey({ monthlyBudgetUsd: 0.0001 });
  await gateway.chat(key).expect(200);
  const [record] = await gateway.usageFor(id);
  await gateway.chat(key).expect(402);

  await gateway.moveToLastMonth(record);

  await gateway.chat(key).expect(200);
});

it('refuses an unpriced model only when the key has a budget', async () => {
  const provider = gateway.app.get(OpenAiProvider);
  vi.spyOn(gateway.app.get(RouterService), 'routesFor').mockReturnValue([
    { model: 'unpriced-model', provider },
  ]);
  const allowedModels = ['unpriced-model'];
  const limited = await gateway.createKey({ allowedModels, monthlyBudgetUsd: 5 });
  const unlimited = await gateway.createKey({ allowedModels });

  await gateway.chat(limited.key, { model: 'unpriced-model' }).expect(403);
  await gateway.chat(unlimited.key, { model: 'unpriced-model' }).expect(200);
});

it('rejects a budget that is not a positive number', async () => {
  await expect(gateway.createKey({ monthlyBudgetUsd: 0 })).rejects.toThrow('400');
});
