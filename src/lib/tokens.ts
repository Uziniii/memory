// Rough token estimation: ~4 characters per token
const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function charsFromTokens(tokens: number): number {
  return tokens * CHARS_PER_TOKEN;
}

export const DEFAULT_TOKEN_LIMIT = 10000; // ~40k chars
