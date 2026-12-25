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

/** The folder claude.exe reads its settings and plugins from. */
export function claudeFolder(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  const chosen = env["CLAUDE_CONFIG_DIR"];
  return chosen === undefined || chosen === "" ? join(home, ".claude") : chosen;
}

/** Claude Code's own settings file. */
export function claudeSettingsFile(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  return join(claudeFolder(env, home), "settings.json");
}
