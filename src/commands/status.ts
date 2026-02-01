import { readdir } from "fs/promises";
import {
  projectExists,
  loadConfig,
  loadIndex,
  getCommitsDir,
  getSessionsDir,
  getFilesDir,
} from "../lib/project";

export async function status(): Promise<void> {
  if (!(await projectExists())) {
    console.error("Project not initialized. Run 'memory init' first.");
    process.exit(1);
  }

  const config = await loadConfig();
  const index = await loadIndex();

  const fileCount = Object.keys(index.files).length;

  // Count context files
  let commitCount = 0;
  let sessionCount = 0;

  try {
    const commitFiles = await readdir(getCommitsDir());
    commitCount = commitFiles.filter((f) => f.endsWith(".md")).length;
  } catch {
    // Directory may not exist
  }

  try {
    const sessionFiles = await readdir(getSessionsDir());
    sessionCount = sessionFiles.filter((f) => f.endsWith(".md")).length;
  } catch {
    // Directory may not exist
  }

  // Get total size of indexed summaries
  let totalSummarySize = 0;
  try {
    const filesDir = getFilesDir();
    totalSummarySize = await getDirSize(filesDir);
  } catch {
    // Directory may not exist
  }

  console.log("Memory Status");
  console.log("=============");
  console.log(`Indexed files:    ${fileCount}`);
  console.log(`Commit summaries: ${commitCount}`);
  console.log(`Session summaries: ${sessionCount}`);
  console.log(`Token limit:      ${config.tokenLimit.toLocaleString()}`);
  console.log(`Summary size:     ${formatBytes(totalSummarySize)}`);
  console.log(`Initialized:      ${config.createdAt}`);
}

async function getDirSize(dir: string): Promise<number> {
  let size = 0;

  async function walk(path: string): Promise<void> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = `${path}/${entry.name}`;
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else {
          const file = Bun.file(fullPath);
          size += file.size;
        }
      }
    } catch {
      // Ignore errors
    }
  }

  await walk(dir);
  return size;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
