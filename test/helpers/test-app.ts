import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { expect, vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import type { CreatedApiKey } from '../../src/keys/keys.service';
import { AuditLog } from '../../src/usage/audit-log.entity';
import { UsageRecord } from '../../src/usage/usage-record.entity';

export const ADMIN = 'Bearer test-admin-token';

/** Starts the whole gateway on a free port, with helpers the tests share. */
export async function startGateway() {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const db = app.get(DataSource);

  return {
    app,
    url,
    stop: () => app.close(),

    async createKey(overrides: object = {}): Promise<CreatedApiKey> {
      const response = await request(url)
        .post('/v1/keys')
        .set('Authorization', ADMIN)
        .send({
          name: 'test',
          allowedModels: ['gpt-4o-mini', 'claude-opus-5-6'],
          allowedTools: [],
          ...overrides,
        })
        .expect(201);
      return response.body;
    },

    chat: (key: string, body: object = {}) =>
      request(url)
        .post('/v1/chat/completions')
        .set('Authorization', `Bearer ${key}`)
        .send({ model: 'cheap', messages: [{ role: 'user', content: 'Hi' }], ...body }),

    usageFor: (apiKeyId: string, count = 1) =>
      waitForRows(() => db.getRepository(UsageRecord).findBy({ apiKeyId }), count),

    moveToLastMonth: (record: UsageRecord) => {
      const createdAt = new Date();
      createdAt.setUTCDate(0); // the last day of the previous month
      return db.getRepository(UsageRecord).update(record.id, { createdAt });
    },

    auditFor: (apiKeyId: string) =>
      waitForRows(() => db.getRepository(AuditLog).findBy({ apiKeyId })),
  };
}

/** The gateway answers first and saves usage just after, so the row may take a moment. */
function waitForRows<T>(find: () => Promise<T[]>, count = 1): Promise<T[]> {
  return vi.waitFor(async () => {
    const rows = await find();
    expect(rows.length).toBeGreaterThanOrEqual(count);
    return rows;
  });
}

export type Gateway = Awaited<ReturnType<typeof startGateway>>;
