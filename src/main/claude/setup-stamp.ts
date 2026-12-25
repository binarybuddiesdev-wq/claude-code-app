import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { SetupStamp } from "../ports";
import { claudeFolder } from "./env";

/**
 * What changes when plugins or skills are added, removed, enabled or disabled. Not the
 * marketplace register: Claude Code rewrites it by itself, which would age everything.
 */
const WATCHED = [
  "settings.json",
  join("plugins", "installed_plugins.json"),
  "skills",
];

/** Only the times are read, never a content (S35). */
export function createSetupStamp(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): SetupStamp {
  const folder = claudeFolder(env, home);
  const changedAt = (name: string) =>
    stat(join(folder, name)).then(
      ({ mtimeMs }) => String(mtimeMs),
      () => "-",
    );
  return {
    read: async () => (await Promise.all(WATCHED.map(changedAt))).join(" "),
  };
}
