interface BunProc {
  stdin: { write(data: Uint8Array): number; flush(): void; end(): void };
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  exited: Promise<number>;
  kill(): void;
}

// One-shot prompt with optional system prompt
export async function runClaudePrompt(
  prompt: string,
  options?: { systemPrompt?: string; workingDir?: string }
): Promise<string> {
  const args = [
    "claude",
    "-p", prompt,
    "--output-format", "text",
  ];

  if (options?.systemPrompt) {
    args.push("--system-prompt", options.systemPrompt);
  }

  const proc = Bun.spawn(args, {
    stdout: "pipe",
    stderr: "pipe",
    cwd: options?.workingDir,
  }) as unknown as BunProc;

  const output = await new Response(proc.stdout).text();
  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(`Claude failed (exit ${exitCode}): ${stderr}`);
  }

  return output.trim();
}
