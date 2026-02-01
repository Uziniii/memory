import { readdir } from "fs/promises";
import { join } from "path";
import {
  projectExists,
  loadConfig,
  getCommitsDir,
  getSessionsDir,
} from "../lib/project";
import { estimateTokens, charsFromTokens } from "../lib/tokens";

interface ContextEntry {
  path: string;
  content: string;
  date: Date;
  type: "commit" | "session";
}

export async function context(): Promise<void> {
  if (!(await projectExists())) {
    // Silently exit if project not initialized
    return;
  }

  const config = await loadConfig();
  const charLimit = charsFromTokens(config.tokenLimit);

  // Load all context entries
  const entries: ContextEntry[] = [];

  // Load commits
  const commitsDir = getCommitsDir();
  try {
    const commitFiles = await readdir(commitsDir);
    for (const file of commitFiles) {
      if (file.endsWith(".md")) {
        const path = join(commitsDir, file);
        const content = await Bun.file(path).text();
        const date = parseDateFromFilename(file);
        entries.push({ path, content, date, type: "commit" });
      }
    }
  } catch {
    // Directory may not exist yet
  }

  // Load sessions
  const sessionsDir = getSessionsDir();
  try {
    const sessionFiles = await readdir(sessionsDir);
    for (const file of sessionFiles) {
      if (file.endsWith(".md")) {
        const path = join(sessionsDir, file);
        const content = await Bun.file(path).text();
        const date = parseDateFromFilename(file);
        entries.push({ path, content, date, type: "session" });
      }
    }
  } catch {
    // Directory may not exist yet
  }

  if (entries.length === 0) {
    return;
  }

  // Sort by date, newest first
  entries.sort((a, b) => b.date.getTime() - a.date.getTime());

  // Build output, respecting token limit
  let output = "## Recent Context\n\n";
  let currentChars = output.length;

  const commits: string[] = [];
  const sessions: string[] = [];

  for (const entry of entries) {
    const entryText = entry.content + "\n\n";
    if (currentChars + entryText.length > charLimit) {
      break;
    }

    currentChars += entryText.length;

    if (entry.type === "commit") {
      commits.push(entry.content);
    } else {
      sessions.push(entry.content);
    }
  }

  if (commits.length > 0) {
    output += "### Recent Commits\n\n";
    for (const commit of commits) {
      output += commit + "\n\n";
    }
  }

  if (sessions.length > 0) {
    output += "### Session Summaries\n\n";
    for (const session of sessions) {
      output += session + "\n\n";
    }
  }

  console.log(output.trim());
}

function parseDateFromFilename(filename: string): Date {
  // Expected format: 2026-02-01-abc123.md or 2026-02-01-143022.md
  const match = filename.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) {
    return new Date(match[1]);
  }
  return new Date(0);
}
