import { mkdir } from "fs/promises";
import { join } from "path";
import { runClaudePrompt } from "../lib/claude";
import { projectExists, getSessionsDir } from "../lib/project";
import { buildSessionSummaryPrompt } from "../prompts/session-summary";

interface HookInput {
  session_id?: string;
  transcript?: string;
  transcript_path?: string;
}

export async function session(args: string[]): Promise<void> {
  const subcommand = args[0];

  if (subcommand !== "save") {
    console.error("Usage: memory session save");
    console.error("Saves session summary from SessionEnd hook");
    process.exit(1);
  }

  if (!(await projectExists())) {
    // Silently exit if project not initialized
    return;
  }

  // Read JSON from stdin (SessionEnd hook provides session info)
  const stdin = await Bun.stdin.text();
  if (!stdin.trim()) {
    return;
  }

  let input: HookInput;
  try {
    input = JSON.parse(stdin);
  } catch {
    return;
  }

  let transcript = input.transcript;

  // If transcript_path is provided, read from file
  if (!transcript && input.transcript_path) {
    try {
      transcript = await Bun.file(input.transcript_path).text();
    } catch {
      return;
    }
  }

  if (!transcript || transcript.length < 100) {
    // Too short to be meaningful
    return;
  }

  // Truncate very long transcripts
  const maxLength = 50000;
  if (transcript.length > maxLength) {
    transcript = transcript.slice(0, maxLength) + "\n... (truncated)";
  }

  // Generate summary
  const prompt = buildSessionSummaryPrompt(transcript);
  const summary = await runClaudePrompt(prompt);

  // Save to sessions directory
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toISOString().slice(11, 19).replace(/:/g, "");
  const filename = `${dateStr}-${timeStr}.md`;

  const sessionsDir = getSessionsDir();
  await mkdir(sessionsDir, { recursive: true });

  const filePath = join(sessionsDir, filename);
  await Bun.write(filePath, summary);
}
