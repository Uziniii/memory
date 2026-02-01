import { mkdir } from "fs/promises";
import { join } from "path";
import {
  getProjectDir,
  getClaudeDir,
  getFilesDir,
  getCommitsDir,
  getSessionsDir,
  getConfigPath,
  getIndexPath,
  getSettingsPath,
  projectExists,
  createDefaultConfig,
} from "../lib/project";

function getAgentsDir(): string {
  return join(getClaudeDir(), "agents");
}

function getSmartExplorerPath(): string {
  return join(getAgentsDir(), "smart-explorer.md");
}

function getTemplatesDir(): string {
  return join(import.meta.dir, "..", "templates");
}


export async function init(): Promise<void> {
  if (await projectExists()) {
    console.log(".project already exists");
    return;
  }

  // Create directory structure
  await mkdir(getProjectDir(), { recursive: true });
  await mkdir(getFilesDir(), { recursive: true });
  await mkdir(getCommitsDir(), { recursive: true });
  await mkdir(getSessionsDir(), { recursive: true });
  await mkdir(getClaudeDir(), { recursive: true });

  // Create config.json
  const config = createDefaultConfig();
  await Bun.write(getConfigPath(), JSON.stringify(config, null, 2));

  // Create index.json
  await Bun.write(getIndexPath(), JSON.stringify({ files: {} }, null, 2));

  // Create .claude/settings.local.json
  const settingsPath = getSettingsPath();
  const settingsFile = Bun.file(settingsPath);
  if (!(await settingsFile.exists())) {
    const settingsTemplatePath = join(getTemplatesDir(), "settings.local.json");
    const settingsContent = await Bun.file(settingsTemplatePath).text();
    await Bun.write(settingsPath, settingsContent);
    console.log(`Created ${settingsPath}`);
  } else {
    console.log(`${settingsPath} already exists, skipping`);
  }

  // Create .claude/agents/smart-explorer.md
  await mkdir(getAgentsDir(), { recursive: true });
  const smartExplorerPath = getSmartExplorerPath();
  const smartExplorerFile = Bun.file(smartExplorerPath);
  if (!(await smartExplorerFile.exists())) {
    const templatePath = join(getTemplatesDir(), "smart-explorer.md");
    const templateContent = await Bun.file(templatePath).text();
    await Bun.write(smartExplorerPath, templateContent);
    console.log(`Created ${smartExplorerPath}`);
  } else {
    console.log(`${smartExplorerPath} already exists, skipping`);
  }

  console.log("Initialized .project directory");
  console.log("\nNext steps:");
  console.log("1. Add .project to .gitignore (optional)");
  console.log("2. Start a Claude Code session - hooks will auto-index files");
}
