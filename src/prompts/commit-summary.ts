export function buildCommitSummaryPrompt(
  commits: Array<{ hash: string; message: string; diff: string }>
): string {
  const commitsText = commits
    .map(
      (c) => `Commit ${c.hash}:
Message: ${c.message}

Diff:
${c.diff}`
    )
    .join("\n\n---\n\n");

  return `You are a code documentation assistant. Summarize the following git commit(s) into a brief context entry.

${commitsText}

Provide a concise summary (2-4 sentences) that covers:
1. What was changed/added/fixed
2. Why (if apparent from the commit message or code)
3. Key files affected

Output ONLY the summary text, no headers or formatting.`;
}
