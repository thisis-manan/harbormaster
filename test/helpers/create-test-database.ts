import { DataSource } from 'typeorm';
import { migrations } from '../../src/database/migrations';

const server = 'postgres://harbormaster:harbormaster@localhost:5434';

/** Runs once, before the test files, so they can safely run in parallel. */
export default async function createTestDatabase() {
  const admin = await new DataSource({
    type: 'postgres',
    url: `${server}/harbormaster`,
  }).initialize();
  const found = await admin.query(
    `SELECT 1 FROM pg_database WHERE datname = 'harbormaster_test'`,
  );
  if (found.length === 0) {
    await admin.query('CREATE DATABASE harbormaster_test');
  }
  await admin.destroy();

  const db = await new DataSource({
    type: 'postgres',
    url: `${server}/harbormaster_test`,
    migrations,
  }).initialize();
  await db.runMigrations();
  await db.destroy();
}
