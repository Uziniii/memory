import { join } from "path";
import { DEFAULT_TOKEN_LIMIT } from "./tokens";

export const PROJECT_DIR = ".project";
export const CLAUDE_DIR = ".claude";

export interface ProjectConfig {
  tokenLimit: number;
  createdAt: string;
}

export interface FileIndexEntry {
  hash: string;
  indexedAt: string;
}

export interface FileIndex {
  files: Record<string, FileIndexEntry>;
}

export function getProjectRoot(): string {
  return process.cwd();
}

export function getProjectDir(): string {
  return join(getProjectRoot(), PROJECT_DIR);
}

export function getClaudeDir(): string {
  return join(getProjectRoot(), CLAUDE_DIR);
}

export function getConfigPath(): string {
  return join(getProjectDir(), "config.json");
}

export function getIndexPath(): string {
  return join(getProjectDir(), "index.json");
}

export function getFilesDir(): string {
  return join(getProjectDir(), "files");
}

export function getContextsDir(): string {
  return join(getProjectDir(), "contexts");
}

export function getCommitsDir(): string {
  return join(getContextsDir(), "commits");
}

export function getSessionsDir(): string {
  return join(getContextsDir(), "sessions");
}

export function getSettingsPath(): string {
  return join(getClaudeDir(), "settings.local.json");
}

export function getFileSummaryPath(filePath: string): string {
  // Convert absolute path to relative, then append .md
  const root = getProjectRoot();
  const relative = filePath.startsWith(root)
    ? filePath.slice(root.length + 1)
    : filePath;
  return join(getFilesDir(), `${relative}.md`);
}

export async function projectExists(): Promise<boolean> {
  const file = Bun.file(getConfigPath());
  return file.exists();
}

export async function loadConfig(): Promise<ProjectConfig> {
  const file = Bun.file(getConfigPath());
  if (!(await file.exists())) {
    throw new Error("Project not initialized. Run 'memory init' first.");
  }
  return file.json();
}

export async function saveConfig(config: ProjectConfig): Promise<void> {
  await Bun.write(getConfigPath(), JSON.stringify(config, null, 2));
}

export async function loadIndex(): Promise<FileIndex> {
  const file = Bun.file(getIndexPath());
  if (!(await file.exists())) {
    return { files: {} };
  }
  return file.json();
}

export async function saveIndex(index: FileIndex): Promise<void> {
  await Bun.write(getIndexPath(), JSON.stringify(index, null, 2));
}

export function createDefaultConfig(): ProjectConfig {
  return {
    tokenLimit: DEFAULT_TOKEN_LIMIT,
    createdAt: new Date().toISOString(),
  };
}

// Injection tracking - track which files have been injected per Claude Code session
export function getInjectionTrackingPath(): string {
  return join(getProjectDir(), "injections.json");
}

export interface InjectionTracking {
  sessions: Record<string, { files: string[]; lastUpdated: string }>;
}

export async function loadInjectionTracking(): Promise<InjectionTracking> {
  try {
    const file = Bun.file(getInjectionTrackingPath());
    if (await file.exists()) {
      return file.json();
    }
  } catch {
    // Ignore errors
  }
  return { sessions: {} };
}

export async function saveInjectionTracking(tracking: InjectionTracking): Promise<void> {
  await Bun.write(getInjectionTrackingPath(), JSON.stringify(tracking, null, 2));
}

// Clean up sessions older than 24 hours
export function cleanOldSessions(tracking: InjectionTracking): InjectionTracking {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const cleaned: InjectionTracking = { sessions: {} };

  for (const [sessionId, data] of Object.entries(tracking.sessions)) {
    const lastUpdated = new Date(data.lastUpdated).getTime();
    if (lastUpdated > cutoff) {
      cleaned.sessions[sessionId] = data;
    }
  }

  return cleaned;
}
