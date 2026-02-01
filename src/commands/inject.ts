import { hashFile } from "../lib/hash";
import {
  loadIndex,
  getFileSummaryPath,
  projectExists,
  getProjectRoot,
  loadInjectionTracking,
  saveInjectionTracking,
  cleanOldSessions,
} from "../lib/project";
import { indexFile } from "./index";

interface HookInput {
  tool_name?: string;
  tool_input?: {
    file_path?: string;
  };
  tool_response?: {
    content?: string;
  };
  session_id?: string;
}

interface HookOutput {
  hookSpecificOutput: {
    hookEventName: string;
    additionalContext: string;
  };
}

export async function inject(args: string[]): Promise<void> {
  const jsonOutput = args.includes("--json");

  if (!jsonOutput) {
    console.error("Usage: memory inject --json");
    console.error("Reads hook JSON from stdin, outputs JSON with additionalContext");
    process.exit(1);
  }

  if (!(await projectExists())) {
    // Silently exit if project not initialized
    return;
  }

  // Read JSON from stdin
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

  const filePath = input.tool_input?.file_path;
  if (!filePath) {
    return;
  }

  const claudeSessionId = input.session_id;

  // Skip files outside project root
  const projectRoot = getProjectRoot();
  if (!filePath.startsWith(projectRoot)) {
    return;
  }

  // Skip binary/non-code files
  if (shouldSkipFile(filePath)) {
    return;
  }

  // Check if file needs indexing (stale or missing)
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    return;
  }

  // Check if already injected in this Claude Code session
  if (claudeSessionId) {
    let tracking = await loadInjectionTracking();
    tracking = cleanOldSessions(tracking);

    const sessionData = tracking.sessions[claudeSessionId];
    if (sessionData?.files.includes(filePath)) {
      // Already injected this session, skip
      return;
    }
  }

  const currentHash = await hashFile(filePath);
  const index = await loadIndex();
  const existing = index.files[filePath];

  let summary: string | null = null;

  if (!existing || existing.hash !== currentHash) {
    // File is new or changed, index it
    summary = await indexFile(filePath);
  } else {
    // Load existing summary
    const summaryPath = getFileSummaryPath(filePath);
    const summaryFile = Bun.file(summaryPath);
    if (await summaryFile.exists()) {
      summary = await summaryFile.text();
    }
  }

  if (summary) {
    const relativePath = filePath.startsWith(projectRoot)
      ? filePath.slice(projectRoot.length + 1)
      : filePath;

    const output: HookOutput = {
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `## File Summary: ${relativePath}\n\n${summary}`,
      },
    };

    console.log(JSON.stringify(output));

    // Track injection for this session
    if (claudeSessionId) {
      let tracking = await loadInjectionTracking();
      tracking = cleanOldSessions(tracking);

      if (!tracking.sessions[claudeSessionId]) {
        tracking.sessions[claudeSessionId] = { files: [], lastUpdated: new Date().toISOString() };
      }
      tracking.sessions[claudeSessionId].files.push(filePath);
      tracking.sessions[claudeSessionId].lastUpdated = new Date().toISOString();

      await saveInjectionTracking(tracking);
    }
  }
}

function shouldSkipFile(filePath: string): boolean {
  const skipExtensions = [
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".ico",
    ".svg",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".mp3",
    ".mp4",
    ".wav",
    ".pdf",
    ".zip",
    ".tar",
    ".gz",
    ".lock",
    ".min.js",
    ".min.css",
  ];

  const skipPatterns = [
    "node_modules",
    ".git",
    ".project",
    "dist/",
    "build/",
    ".next/",
    "coverage/",
  ];

  const lower = filePath.toLowerCase();

  for (const ext of skipExtensions) {
    if (lower.endsWith(ext)) {
      return true;
    }
  }

  for (const pattern of skipPatterns) {
    if (filePath.includes(pattern)) {
      return true;
    }
  }

  return false;
}
