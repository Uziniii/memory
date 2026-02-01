#!/usr/bin/env bun

import { init } from "./commands/init";
import { index } from "./commands/index";
import { inject } from "./commands/inject";
import { context } from "./commands/context";
import { commit } from "./commands/commit";
import { session } from "./commands/session";
import { status } from "./commands/status";

const args = process.argv.slice(2);
const command = args[0];

async function main() {
  switch (command) {
    case "init":
      await init();
      break;
    case "index":
      await index(args.slice(1));
      break;
    case "inject":
      await inject(args.slice(1));
      break;
    case "context":
      await context();
      break;
    case "commit":
      await commit();
      break;
    case "session":
      await session(args.slice(1));
      break;
    case "status":
      await status();
      break;
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    default:
      if (command) {
        console.error(`Unknown command: ${command}`);
      }
      printHelp();
      process.exit(command ? 1 : 0);
  }
}

function printHelp() {
  console.log(`
memory - Persistent memory for Claude Code sessions

Usage: memory <command> [options]

Commands:
  init              Initialize .project + .claude/settings.local.json
  index --from-hook Index file from stdin (hook passes JSON input)
  inject --json     Output JSON with additionalContext for PostToolUse hook
  context           Print aggregated context (plain text for SessionStart)
  commit            Summarize recent commit(s), save to contexts
  session save      Save session summary on SessionEnd
  status            Show index stats
  help              Show this help message
`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
