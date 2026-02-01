import { query } from "@anthropic-ai/claude-agent-sdk";
import { getProjectRoot, getFileSummaryPath, getProjectDir } from "./project";
import { join } from "path";

const INDEXER_SYSTEM_PROMPT = `You are a code indexing assistant. Your only job is to read files and write concise summaries.

When given a file path and output path:
1. Read the source file using the Read tool
2. Write a brief summary (2-5 sentences) to the output path using the Write tool, covering:
   - The main purpose of this file
   - Key exports/functions/classes and what they do
   - Important dependencies or patterns used

Write ONLY the summary text. No headers, no markdown formatting, no explanations.
Do not include phrases like "This file contains" - just describe what it does directly.`;

const CONTEXT_THRESHOLD = 0.4; // Reset session when context exceeds 40%

// Session state file path
function getSessionPath(): string {
  return join(getProjectDir(), "indexer-session.json");
}

// Load persisted session ID
async function loadSessionId(): Promise<string | null> {
  try {
    const file = Bun.file(getSessionPath());
    if (await file.exists()) {
      const data = await file.json();
      return data.sessionId || null;
    }
  } catch {
    // Ignore errors
  }
  return null;
}

// Save session ID for reuse
async function saveSessionId(sessionId: string | null): Promise<void> {
  await Bun.write(getSessionPath(), JSON.stringify({ sessionId }));
}

// Check context usage and clear if above threshold
async function checkAndResetSession(sessionId: string, debug = false): Promise<void> {
  const response = query({
    prompt: "/context",
    options: {
      maxTurns: 1,
      resume: sessionId,
    },
  });

  let contextPercent = 0;

  for await (const message of response) {
    // Parse context info from assistant message
    if (message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if ("text" in block) {
          // Look for percentage in the response (e.g., "25%" or "25.5%")
          const match = block.text.match(/(\d+(?:\.\d+)?)\s*%/);
          if (match) {
            contextPercent = parseFloat(match[1]);
          }
          if (debug) {
            console.error("Context check:", block.text);
          }
        }
      }
    }
  }

  if (debug) {
    console.error(`Context usage: ${contextPercent}%, threshold: ${CONTEXT_THRESHOLD * 100}%`);
  }

  if (contextPercent > CONTEXT_THRESHOLD * 100) {
    if (debug) {
      console.error("Context above threshold, clearing session...");
    }
    // Clear the session
    const clearResponse = query({
      prompt: "/clear",
      options: {
        maxTurns: 1,
        resume: sessionId,
      },
    });

    for await (const message of clearResponse) {
      if (message.type === "system" && message.subtype === "init") {
        // New session started, save null to force fresh session next time
        await saveSessionId(null);
        if (debug) {
          console.error("Session cleared");
        }
      }
    }
  }
}

export async function indexFileWithSession(filePath: string, debug = false): Promise<void> {
  const projectRoot = getProjectRoot();
  const outputPath = getFileSummaryPath(filePath);

  // Load existing session ID for resumption
  const existingSessionId = await loadSessionId();

  const prompt = `Read and summarize: ${filePath}\nWrite summary to: ${outputPath}`;

  if (debug) {
    console.error("Starting indexer with prompt:", prompt);
    console.error("Resuming session:", existingSessionId || "(new session)");
  }

  // Use Agent SDK query
  const response = query({
    prompt,
    options: {
      systemPrompt: INDEXER_SYSTEM_PROMPT,
      allowedTools: ["Read", "Write", "Glob", "Grep"],
      permissionMode: "acceptEdits",
      cwd: projectRoot,
      ...(existingSessionId && { resume: existingSessionId }),
    },
  });

  // Process messages
  for await (const message of response) {
    // Capture session ID from init message
    if (message.type === "system" && message.subtype === "init") {
      const sessionId = message.session_id;
      if (sessionId) {
        await saveSessionId(sessionId);
        if (debug) {
          console.error("Session ID captured:", sessionId);
        }
      }
    }

    // Log assistant messages in debug mode
    if (debug && message.type === "assistant" && message.message?.content) {
      for (const block of message.message.content) {
        if ("text" in block) {
          console.error("Claude:", block.text);
        } else if ("name" in block) {
          console.error("Tool:", block.name);
        }
      }
    }

    // Log result
    if (debug && message.type === "result") {
      console.error("Result:", message.subtype);
    }
  }

  // Check context usage and reset if needed
  const currentSessionId = await loadSessionId();
  if (currentSessionId) {
    await checkAndResetSession(currentSessionId, debug);
  }
}
