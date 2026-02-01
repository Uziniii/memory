import { $ } from "bun";
import { mkdir } from "fs/promises";
import { join } from "path";
import { runClaudePrompt } from "../lib/claude";
import { projectExists, getCommitsDir } from "../lib/project";
import { buildCommitSummaryPrompt } from "../prompts/commit-summary";

interface Commit {
  hash: string;
  message: string;
  date: Date;
  diff: string;
}

export async function commit(): Promise<void> {
  if (!(await projectExists())) {
    console.error("Project not initialized. Run 'memory init' first.");
    process.exit(1);
  }

  // Get recent commits (last 24 hours or last 10, whichever is smaller)
  const commits = await getRecentCommits();

  if (commits.length === 0) {
    console.log("No new commits to summarize");
    return;
  }

  // Group commits that can be squashed (within 30min window, similar messages)
  const groups = groupCommits(commits);

  console.log(`Found ${commits.length} commits in ${groups.length} group(s)`);

  for (const group of groups) {
    await summarizeCommitGroup(group);
  }

  console.log("Commit summaries saved");
}

async function getRecentCommits(): Promise<Commit[]> {
  try {
    // Get commits from last 24 hours
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const logOutput =
      await $`git log --since="${since}" --format="%H|%s|%aI" -n 10`.text();

    if (!logOutput.trim()) {
      return [];
    }

    const commits: Commit[] = [];
    const lines = logOutput.trim().split("\n");

    for (const line of lines) {
      const [hash, message, dateStr] = line.split("|");
      if (!hash) continue;

      // Get diff for this commit
      const diff = await $`git show --stat --patch ${hash}`.text();

      commits.push({
        hash: hash.slice(0, 7),
        message,
        date: new Date(dateStr),
        diff: truncateDiff(diff),
      });
    }

    return commits;
  } catch {
    // Not a git repo or git not available
    return [];
  }
}

function truncateDiff(diff: string): string {
  const maxLength = 5000;
  if (diff.length <= maxLength) {
    return diff;
  }
  return diff.slice(0, maxLength) + "\n... (truncated)";
}

function groupCommits(commits: Commit[]): Commit[][] {
  if (commits.length === 0) return [];

  const groups: Commit[][] = [];
  let currentGroup: Commit[] = [commits[0]];

  for (let i = 1; i < commits.length; i++) {
    const current = commits[i];
    const prev = commits[i - 1];

    // Check if within 30 minutes and similar message
    const timeDiff = Math.abs(prev.date.getTime() - current.date.getTime());
    const thirtyMinutes = 30 * 60 * 1000;

    if (timeDiff < thirtyMinutes && areSimilarMessages(prev.message, current.message)) {
      currentGroup.push(current);
    } else {
      groups.push(currentGroup);
      currentGroup = [current];
    }
  }

  groups.push(currentGroup);
  return groups;
}

function areSimilarMessages(a: string, b: string): boolean {
  // Simple heuristic: same first word or one is prefix of other
  const aWords = a.toLowerCase().split(/\s+/);
  const bWords = b.toLowerCase().split(/\s+/);

  if (aWords[0] === bWords[0]) return true;
  if (a.toLowerCase().startsWith(b.toLowerCase().slice(0, 10))) return true;
  if (b.toLowerCase().startsWith(a.toLowerCase().slice(0, 10))) return true;

  return false;
}

async function summarizeCommitGroup(commits: Commit[]): Promise<void> {
  const prompt = buildCommitSummaryPrompt(commits);
  const summary = await runClaudePrompt(prompt);

  // Create filename from first commit's date and hash
  const firstCommit = commits[0];
  const dateStr = firstCommit.date.toISOString().slice(0, 10);
  const hashes = commits.map((c) => c.hash).join("-");
  const filename = `${dateStr}-${hashes}.md`;

  const commitsDir = getCommitsDir();
  await mkdir(commitsDir, { recursive: true });

  const filePath = join(commitsDir, filename);

  // Build content with metadata
  const content = `**Commits:** ${commits.map((c) => c.hash).join(", ")}

${summary}`;

  await Bun.write(filePath, content);
}
