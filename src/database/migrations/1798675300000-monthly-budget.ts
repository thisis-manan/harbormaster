import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Existing keys get no budget, so they keep working as before. */
export class MonthlyBudget1798675300000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`ALTER TABLE "api_keys" ADD "monthlyBudgetUsd" double precision`);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`ALTER TABLE "api_keys" DROP COLUMN "monthlyBudgetUsd"`);
  }
}
