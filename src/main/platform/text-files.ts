import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import { err, ok } from "../../shared/errors";
import type { TextFiles } from "../ports";

/** shortcut: no diff for larger files; raise it when the card can fold long runs. */
const MAX_BYTES = 200_000;

// A network or device path: reading one would reach over the network.
const isRemote = (path: string) => /^[\\/]{2}/.test(path);
// Never read, whatever asks for it (project rule 4).
const isSecret = (path: string) =>
  basename(path).toLowerCase() === ".credentials.json";

const refused = () => err("IO_ERROR", "This file cannot be shown");

export function createTextFiles(): TextFiles {
  return {
    async read(path) {
      if (!isAbsolute(path) || isRemote(path) || isSecret(path)) {
        return refused();
      }
      try {
        const found = await lstat(path);
        if (!found.isFile() || found.size > MAX_BYTES) return refused();
        const real = await realpath(path);
        if (isRemote(real) || isSecret(real)) return refused();
        const bytes = await readFile(real);
        return bytes.includes(0) ? refused() : ok(bytes.toString("utf8"));
      } catch (error: unknown) {
        const isMissing =
          error instanceof Error && "code" in error && error.code === "ENOENT";
        return isMissing ? ok(null) : refused();
      }
    },
  };
}
