// @ts-check
// Runs as `preinstall`: refuses any package manager other than pnpm (CLAUDE.md rule 13).
import { pathToFileURL } from "node:url";

/**
 * True when the install was started by pnpm.
 * @param {string | undefined} userAgent the `npm_config_user_agent` value
 * @returns {boolean}
 */
export function isPnpmUserAgent(userAgent) {
  return userAgent !== undefined && userAgent.startsWith("pnpm/");
}

function main() {
  if (!isPnpmUserAgent(process.env["npm_config_user_agent"])) {
    process.stderr.write(
      "This project uses pnpm only. Install with `pnpm install` (see CLAUDE.md rule 13).\n",
    );
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
