import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

/** What the app shows a card for. Kinds that would run when opened are not among them. */
const DOCUMENT = /\.(?:docx|xlsx|pptx|pdf|csv)$/i;
// Bounds on a large project folder.
const MAX_DEPTH = 3;
const MAX_ENTRIES = 5000;
const MAX_FILES = 10;
/** File times are coarser than the clock. */
const SLACK_MS = 1000;

/**
 * The documents in a folder written since a moment, the newest first. Links are not
 * followed, so nothing outside the folder is found (S49).
 */
export async function madeSince(
  folder: string,
  since: Date,
): Promise<string[]> {
  const found: { path: string; at: number }[] = [];
  let left = MAX_ENTRIES;
  let level = [folder];
  for (let depth = 0; depth < MAX_DEPTH && level.length > 0; depth += 1) {
    const deeper: string[] = [];
    for (const current of level) {
      const entries = await readdir(current, { withFileTypes: true }).catch(
        () => [],
      );
      for (const entry of entries) {
        if ((left -= 1) < 0) break;
        const { name } = entry;
        // Dot folders and Office's lock files are not the user's documents.
        if (name.startsWith(".") || name.startsWith("~$")) continue;
        const path = join(current, name);
        if (entry.isDirectory()) {
          if (name !== "node_modules") deeper.push(path);
        } else if (entry.isFile() && DOCUMENT.test(name)) {
          const times = await stat(path).catch(() => undefined);
          if (times === undefined) continue;
          // A copied file keeps its old change time, but is newly made.
          const at = Math.max(times.mtimeMs, times.birthtimeMs);
          if (at >= since.getTime() - SLACK_MS) found.push({ path, at });
        }
      }
    }
    level = deeper;
  }
  return found
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_FILES)
    .map((each) => each.path);
}
