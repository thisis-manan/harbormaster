const USD_PER_MILLION_TOKENS: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
};

export function estimateCost(
  model: string | undefined,
  promptTokens: number,
  completionTokens: number,
): number {
  if (!model) {
    return 0;
  }
  const price = USD_PER_MILLION_TOKENS[model];
  if (!price) {
    return 0;
  }
  return (promptTokens * price.input + completionTokens * price.output) / 1_000_000;
}
