/** Update these when a provider changes its prices or you configure a new model. */
const USD_PER_MILLION_TOKENS: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'claude-opus-5-6': { input: 4, output: 20 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
};

export function hasPrice(model: string): boolean {
  return model in USD_PER_MILLION_TOKENS;
}

/** Returns null for a model with no listed price, so an unknown cost is never saved as $0. */
export function estimateCost(
  model: string | undefined,
  promptTokens: number,
  completionTokens: number,
): number | null {
  const price = model ? USD_PER_MILLION_TOKENS[model] : undefined;
  if (!price) {
    return null;
  }
  return (promptTokens * price.input + completionTokens * price.output) / 1_000_000;
}
