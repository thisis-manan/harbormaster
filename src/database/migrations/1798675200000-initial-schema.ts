import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Early versions created these tables without migrations. IF NOT EXISTS keeps that data,
 * and the one column that has changed since then is updated below.
 */
export class InitialSchema1798675200000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
      CREATE TABLE IF NOT EXISTS "api_keys" (
        "id" uuid PRIMARY KEY,
        "name" varchar NOT NULL,
        "keyHash" varchar NOT NULL UNIQUE,
        "prefix" varchar NOT NULL,
        "allowedModels" text[] NOT NULL DEFAULT '{}',
        "allowedTools" text[] NOT NULL DEFAULT '{}',
        "rateLimitPerMinute" integer NOT NULL DEFAULT 60,
        "revokedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS "usage_records" (
        "id" uuid PRIMARY KEY,
        "apiKeyId" uuid NOT NULL REFERENCES "api_keys" ("id"),
        "model" text,
        "provider" text,
        "promptTokens" integer NOT NULL DEFAULT 0,
        "completionTokens" integer NOT NULL DEFAULT 0,
        "costUsd" double precision,
        "latencyMs" integer NOT NULL,
        "streamed" boolean NOT NULL DEFAULT false,
        "status" varchar NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" uuid PRIMARY KEY,
        "apiKeyId" uuid NOT NULL REFERENCES "api_keys" ("id"),
        "kind" varchar NOT NULL,
        "decision" varchar NOT NULL,
        "model" text,
        "toolName" text,
        "reason" text,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.query(
      `ALTER TABLE "usage_records" ALTER "costUsd" DROP NOT NULL, ALTER "costUsd" DROP DEFAULT`,
    );
    await db.query(`CREATE INDEX ON "usage_records" ("apiKeyId", "createdAt")`);
    await db.query(`CREATE INDEX ON "audit_logs" ("apiKeyId", "createdAt")`);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`DROP TABLE "audit_logs", "usage_records", "api_keys"`);
  }
}
