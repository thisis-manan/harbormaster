import type { LlmResult, LlmStreamChunk } from './llm-provider';

export function toChatCompletion(result: LlmResult) {
  return {
    id: result.id,
    object: 'chat.completion' as const,
    created: Math.floor(Date.now() / 1000),
    model: result.model,
    choices: [
      {
        index: 0,
        message: { role: 'assistant' as const, content: result.content },
        finish_reason: result.finishReason,
      },
    ],
    usage: {
      prompt_tokens: result.promptTokens,
      completion_tokens: result.completionTokens,
      total_tokens: result.promptTokens + result.completionTokens,
    },
  };
}

export function toChatCompletionChunk(id: string, model: string, chunk: LlmStreamChunk) {
  return {
    id,
    object: 'chat.completion.chunk' as const,
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        delta: chunk.content ? { content: chunk.content } : {},
        finish_reason: chunk.finishReason ?? null,
      },
    ],
  };
}
