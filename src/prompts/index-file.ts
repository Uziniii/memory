export function buildIndexPrompt(filePath: string, content: string): string {
  return `You are a code documentation assistant. Analyze the following file and provide a concise summary.

File: ${filePath}

<file_content>
${content}
</file_content>

Provide a brief summary (2-5 sentences) that covers:
1. The main purpose of this file
2. Key exports/functions/classes and what they do
3. Important dependencies or patterns used

Keep it concise and useful for someone who needs to quickly understand what this file does.
Output ONLY the summary text, no headers or formatting.`;
}
