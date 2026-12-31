import type { ProviderName } from '../routing/llm-provider';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  databaseUrl: string;
  redisUrl: string;
  adminToken: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  geminiApiKey: string;
  cheapModel: string;
  strongModel: string;
  cheapProvider: ProviderName;
  strongProvider: ProviderName;
  mcpUpstreamUrl: string;
}

export default function configuration(): AppConfig {
  return {
    port: parseInt(process.env.PORT ?? '3000', 10),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    databaseUrl: process.env.DATABASE_URL ?? '',
    redisUrl: process.env.REDIS_URL ?? '',
    adminToken: process.env.ADMIN_TOKEN ?? '',
    openaiApiKey: process.env.OPENAI_API_KEY ?? '',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    cheapModel: process.env.CHEAP_MODEL ?? 'gpt-4o-mini',
    strongModel: process.env.STRONG_MODEL ?? 'claude-opus-5-6',
    cheapProvider: (process.env.CHEAP_PROVIDER as ProviderName) ?? 'openai',
    strongProvider: (process.env.STRONG_PROVIDER as ProviderName) ?? 'anthropic',
    mcpUpstreamUrl: process.env.MCP_UPSTREAM_URL ?? '',
  };
}
