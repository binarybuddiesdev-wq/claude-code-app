const REMOVED = new Set([
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ELECTRON_RUN_AS_NODE",
  "NODE_OPTIONS",
]);

/** The parent environment without the S21 variables; Windows ignores their case. */
export function buildEnv(
  parent: Readonly<Record<string, string | undefined>>,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(parent).filter(([name]) => !REMOVED.has(name.toUpperCase())),
  );
}
