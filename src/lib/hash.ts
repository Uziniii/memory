import { createHash } from "crypto";

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 12);
}

export async function hashFile(filePath: string): Promise<string> {
  const file = Bun.file(filePath);
  const content = await file.text();
  return hashContent(content);
}
