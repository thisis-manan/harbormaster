import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const postgres = 'postgres://harbormaster:harbormaster@localhost:5434';

export default defineConfig({
  // NestJS needs decorator metadata, which the default compiler does not emit.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: 'test/helpers/create-test-database.ts',
    env: {
      NODE_ENV: 'test',
      // Kept apart from development data: another database, and Redis database 1.
      DATABASE_URL: `${postgres}/harbormaster_test`,
      REDIS_URL: 'redis://localhost:6379/1',
      ADMIN_TOKEN: 'test-admin-token',
      OPENAI_API_KEY: 'test-openai-key',
      ANTHROPIC_API_KEY: 'test-anthropic-key',
      CHEAP_MODEL: 'gpt-4o-mini',
      CHEAP_PROVIDER: 'openai',
      STRONG_MODEL: 'claude-opus-5-6',
      STRONG_PROVIDER: 'anthropic',
    },
  },
});
