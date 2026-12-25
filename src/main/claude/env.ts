import { join } from "node:path";

const REMOVED = new Set([
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ELECTRON_RUN_AS_NODE",
  "NODE_OPTIONS",
]);

/** The parent environment without the S21 variables; Windows ignores their case. */
export function buildEnv(
  parent: Readonly<Record<string, string | undefined>>,
  isMemoryOff = false,
): Record<string, string | undefined> {
  const env = Object.fromEntries(
    Object.entries(parent).filter(([name]) => !REMOVED.has(name.toUpperCase())),
  );
  // Claude Code's own switch; unset leaves the user's choice alone (03).
  return isMemoryOff ? { ...env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" } : env;
}

/** Claude Code's own settings, in the folder claude.exe reads them from. */
export function claudeSettingsFile(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  const chosen = env["CLAUDE_CONFIG_DIR"];
  const folder =
    chosen === undefined || chosen === "" ? join(home, ".claude") : chosen;
  return join(folder, "settings.json");
}
