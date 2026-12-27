import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import {
  basename,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
  dirname,
} from "node:path";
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

const MAX_DIGESTED = 20_000_000;

// Bounds on one search: the folder may be anything, a home folder included.
const MAX_SEEN = 5000;
const MAX_FOUND = 20;
const SKIPPED = new Set([".git", "node_modules"]);

// The path goes into the message after "@", where Claude Code reads what it takes for a
// path without asking: "~" is the home folder there, space before "@" starts another, and
// what follows "#" is dropped, so "..#x" would be the parent folder.
const isMisread = (name: string) =>
  name.startsWith("~") || /#|[^\S ]|\s@/.test(name);

/** The names below `folder`, nearest first. A link is never followed or listed. */
async function walk(folder: string): Promise<string[]> {
  const found: string[] = [];
  const folders = [""];
  let seen = 0;
  for (const below of folders) {
    let entries;
    try {
      entries = await readdir(join(folder, below), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      seen += 1;
      if (seen > MAX_SEEN) return found;
      if (isMisread(entry.name)) continue;
      const path = below === "" ? entry.name : `${below}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIPPED.has(entry.name)) folders.push(path);
      } else if (entry.isFile() && !isSecret(entry.name)) found.push(path);
    }
  }
  return found;
}

/** The parts below `folder`, or undefined for a path outside it. */
function partsBelow(folder: string, path: string): string[] | undefined {
  const below = relative(folder, resolve(path));
  const parts = below.split(sep);
  const isOutside = below === "" || isAbsolute(below) || parts[0] === "..";
  return isOutside || parts.some(isDisguised) ? undefined : parts;
}

/**
 * The file below `folder` that `path` leads to, or null when there is none. An error for
 * anything else: outside, a link, a second hard link or Claude's credentials.
 */
async function plainFile(folder: string, path: string) {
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
    if (!found?.isFile() || found.nlink > 1) return refused();
    // The file's true name, as a short 8.3 one hides its ending; the folder as it was
    // asked for, as a mapped drive resolves to a share.
    const real = await realpath(current);
    if (isSecret(real)) return refused();
    return ok({
      path: join(dirname(current), basename(real)),
      size: found.size,
    });
  } catch (error: unknown) {
    const isMissing =
      error instanceof Error && "code" in error && error.code === "ENOENT";
    return isMissing ? ok(null) : refused();
  }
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
    async list(folder, query) {
      if (isRemote(folder)) return [];
      const wanted = query.toLowerCase().replaceAll("\\", "/");
      const starts = (path: string) =>
        path
          .slice(path.lastIndexOf("/") + 1)
          .toLowerCase()
          .startsWith(wanted);
      const matching = (await walk(folder))
        .filter((path) => path.toLowerCase().includes(wanted))
        .toSorted(
          (a, b) =>
            Number(starts(b)) - Number(starts(a)) ||
            a.length - b.length ||
            a.localeCompare(b),
        );
      const found: string[] = [];
      for (const path of matching) {
        if (found.length === MAX_FOUND) break;
        // A second hard link could be the credentials file under another name.
        const only = await lstat(join(folder, path)).then(
          (stats) => stats.nlink === 1,
          () => false,
        );
        if (only) found.push(path);
      }
      return found;
    },
    async digest(folder, path) {
      const found = await plainFile(folder, path);
      if (!found.ok) return found;
      if (found.value === null) return ok(null);
      if (found.value.size > MAX_DIGESTED) return refused();
      try {
        const bytes = await readFile(found.value.path);
        return ok(createHash("sha256").update(bytes).digest("hex"));
      } catch {
        return refused();
      }
    },
    async locate(folder, path) {
      const found = await plainFile(folder, path);
      if (!found.ok) return found;
      return found.value === null
        ? err("FILE_GONE", "The file is not there any more")
        : ok(found.value.path);
    },
    // Only inside the chat's folder, so a request cannot reach other files or shares.
    async read(folder, path) {
      const found = await plainFile(folder, path);
      if (!found.ok) return found;
      if (found.value === null) return ok(null);
      if (found.value.size > MAX_BYTES) return refused();
      try {
        const bytes = await readFile(found.value.path);
        return bytes.includes(0) ? refused() : ok(bytes.toString("utf8"));
      } catch {
        return refused();
      }
    },
  };
}
