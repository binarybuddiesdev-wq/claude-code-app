import { isAbsolute } from "node:path";
import { z } from "zod";
import type { SessionStart } from "../ports";

const SessionIdSchema = z.uuid();

/**
 * The argument list of 03-CLI-PROTOCOL §2. No user text goes in it (S18). The two values
 * that are not fixed words are checked, so neither can be read as a flag (S20).
 */
export function buildArgs(start: SessionStart): string[] {
  if (!SessionIdSchema.safeParse(start.sessionId).success) {
    throw new Error("sessionId must be a UUID");
  }
  if (
    start.forkFrom !== undefined &&
    !SessionIdSchema.safeParse(start.forkFrom).success
  ) {
    throw new Error("forkFrom must be a UUID");
  }
  // An empty working directory would silently run claude.exe in the app's own folder.
  if (!isAbsolute(start.cwd)) {
    throw new Error("cwd must be an absolute path");
  }
  if (start.addDir !== undefined && !isAbsolute(start.addDir)) {
    throw new Error("addDir must be an absolute path");
  }
  return [
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    // Hooks alone take a minute to start, and a question about limits needs none.
    ...(start.isUsageOnly === true
      ? ["--setting-sources", "", "--strict-mcp-config"]
      : []),
    "--include-partial-messages",
    "--permission-prompt-tool",
    "stdio",
    "--permission-mode",
    start.mode,
    ...sessionArgs(start),
    ...(start.isIncognito === true ? ["--no-session-persistence"] : []),
    ...(start.model === "default" ? [] : ["--model", start.model]),
    ...(start.effort === "default" ? [] : ["--effort", start.effort]),
    ...(start.addDir === undefined ? [] : ["--add-dir", start.addDir]),
  ];
}

/** An imported chat starts from the terminal session, as a copy of its own (F34). */
function sessionArgs({ isResume, sessionId, forkFrom }: SessionStart) {
  if (isResume) return ["--resume", sessionId];
  return forkFrom === undefined
    ? ["--session-id", sessionId]
    : ["--resume", forkFrom, "--fork-session", "--session-id", sessionId];
}
