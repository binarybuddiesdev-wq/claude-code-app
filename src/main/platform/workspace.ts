import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { err, ok } from "../../shared/errors";
import type { Workspace } from "../ports";

export function createWorkspace(documents: () => string): Workspace {
  return {
    async ensure() {
      const path = join(documents(), "Claude Code App");
      return mkdir(path, { recursive: true }).then(
        () => ok(path),
        () => err("IO_ERROR", "The workspace folder could not be created"),
      );
    },
  };
}
