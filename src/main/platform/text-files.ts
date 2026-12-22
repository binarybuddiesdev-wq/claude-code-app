import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { err, ok } from "../../shared/errors";
import type { TextFiles } from "../ports";

/** shortcut: no diff for larger files; raise it when the card can fold long runs. */
const MAX_BYTES = 200_000;

// A network or device path: reading one would reach over the network.
const isRemote = (path: string) => /^[\\/]{2}/.test(path);
// Never read, whatever asks for it (project rule 4).
const isSecret = (path: string) =>
  basename(path).toLowerCase() === ".credentials.json";
// Windows reads these as another name: a data stream, or a trimmed dot or space.
const isDisguised = (part: string) => part.includes(":") || /[. ]$/.test(part);

const refused = () => err("IO_ERROR", "This file cannot be shown");

/** The parts below `folder`, or undefined for a path outside it. */
function partsBelow(folder: string, path: string): string[] | undefined {
  const below = relative(folder, resolve(path));
  const parts = below.split(sep);
  const isOutside = below === "" || isAbsolute(below) || parts[0] === "..";
  return isOutside || parts.some(isDisguised) ? undefined : parts;
}

export function createTextFiles(): TextFiles {
  return {
    async isFolder(path) {
      // A network path is never touched just to open an old chat.
      if (isRemote(path)) return false;
      try {
        return (await stat(path)).isDirectory();
      } catch {
        return false;
      }
    },
    // Only inside the chat's folder, so a request cannot reach other files or shares.
    async read(folder, path) {
      if (!isAbsolute(path) || isRemote(path)) return refused();
      const parts = partsBelow(folder, path);
      if (parts === undefined || isSecret(path)) return refused();
      try {
        // Each part before the next: a link is seen before anything follows it.
        let current = resolve(folder);
        let found;
        for (const part of parts) {
          current = join(current, part);
          found = await lstat(current);
          if (found.isSymbolicLink()) return refused();
        }
        // A second hard link could be the credentials file under another name.
        if (!found?.isFile() || found.nlink > 1 || found.size > MAX_BYTES) {
          return refused();
        }
        if (isSecret(await realpath(current))) return refused();
        const bytes = await readFile(current);
        return bytes.includes(0) ? refused() : ok(bytes.toString("utf8"));
      } catch (error: unknown) {
        const isMissing =
          error instanceof Error && "code" in error && error.code === "ENOENT";
        return isMissing ? ok(null) : refused();
      }
    },
  };
}
