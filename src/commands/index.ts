import { mkdir } from "fs/promises";
import { dirname, join } from "path";
import { hashFile } from "../lib/hash";
import { indexFileWithSession } from "../lib/indexer";
import {
  loadIndex,
  saveIndex,
  getFileSummaryPath,
  projectExists,
  getProjectRoot,
} from "../lib/project";

interface HookInput {
  tool_name?: string;
  tool_input?: {
    file_path?: string;
  };
  tool_response?: {
    content?: string;
  };
}

export async function index(args: string[]): Promise<void> {
  const fromHook = args.includes("--from-hook");
  const fileFlag = args.includes("--file");
  const debug = args.includes("--debug");

  if (!fromHook && !fileFlag) {
    console.error("Usage: memory index --from-hook [--debug]");
    console.error("       memory index --file <path> [--debug]");
    process.exit(1);
  }

  if (!(await projectExists())) {
    if (fileFlag) {
      console.error("Project not initialized. Run 'memory init' first.");
      process.exit(1);
    }
    // Silently exit if project not initialized (hook may fire in non-memory projects)
    return;
  }

  // Direct file indexing mode
  if (fileFlag) {
    const fileIndex = args.indexOf("--file");
    const filePath = args[fileIndex + 1];

    if (!filePath) {
      console.error("Error: --file requires a path argument");
      process.exit(1);
    }

    const projectRoot = getProjectRoot();
    const absolutePath = filePath.startsWith("/") ? filePath : join(projectRoot, filePath);

    const file = Bun.file(absolutePath);
    if (!(await file.exists())) {
      console.error(`File not found: ${absolutePath}`);
      process.exit(1);
    }

    if (shouldSkipFile(absolutePath)) {
      console.error(`Skipping file: ${absolutePath}`);
      return;
    }

    const summary = await indexFile(absolutePath, debug);
    if (summary) {
      console.log(`Indexed: ${filePath}`);
    }
    return;
  }

  // Hook mode - read JSON from stdin
  const stdin = await Bun.stdin.text();
  if (!stdin.trim()) {
    return;
  }

  let input: HookInput;
  try {
    input = JSON.parse(stdin);
  } catch {
    console.error("Invalid JSON input");
    return;
  }

  const filePath = input.tool_input?.file_path;
  if (!filePath) {
    return;
  }

  // Skip non-existent files
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    return;
  }

  // Skip files outside project root
  const projectRoot = getProjectRoot();
  if (!filePath.startsWith(projectRoot)) {
    return;
  }

  // Skip binary files and common non-code files
  if (shouldSkipFile(filePath)) {
    return;
  }

  await indexFile(filePath, debug);
}

export async function indexFile(filePath: string, debug = false): Promise<string | null> {
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    return null;
  }

  const hash = await hashFile(filePath);
  const summaryPath = getFileSummaryPath(filePath);

  // Check if already indexed with same hash
  const index = await loadIndex();
  const existing = index.files[filePath];
  if (existing && existing.hash === hash) {
    const summaryFile = Bun.file(summaryPath);
    if (await summaryFile.exists()) {
      return summaryFile.text();
    }
  }

  // Ensure parent directory exists for Claude to write to
  await mkdir(dirname(summaryPath), { recursive: true });

  // Claude reads the file and writes the summary directly
  await indexFileWithSession(filePath, debug);

  // Update index
  index.files[filePath] = {
    hash,
    indexedAt: new Date().toISOString(),
  };
  await saveIndex(index);

  // Return the summary that Claude wrote
  const summaryFile = Bun.file(summaryPath);
  if (await summaryFile.exists()) {
    return summaryFile.text();
  }
  return null;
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
