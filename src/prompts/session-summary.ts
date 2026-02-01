export function buildSessionSummaryPrompt(transcript: string): string {
  return `You are a code documentation assistant. Summarize the following Claude Code session into a brief context entry for future sessions.

<session_transcript>
${transcript}
</session_transcript>

Provide a concise summary (3-6 bullet points) that covers:
1. What was worked on
2. Key decisions made
3. Problems encountered and solutions
4. Any unfinished work or TODOs

Format as a simple bullet list. Output ONLY the bullet points, no headers.`;
}
