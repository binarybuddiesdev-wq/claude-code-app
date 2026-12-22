import { lstat, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { err, ok } from "../../shared/errors";
import type { Workspace } from "../ports";
import { readJson, writeJson } from "./json-file";

const RecordSchema = z.strictObject({ path: z.string() }).nullable();

/**
 * `Documents\Claude Code App`. It is used without a trust prompt, so only when the app
 * made it, or found it empty, and recorded that (S29).
 */
export function createWorkspace(
  documents: () => string,
  recordFile: string,
): Workspace {
  return {
    async ensure() {
      const path = join(documents(), "Claude Code App");
      const found = await inspect(path);
      if (found === null) {
        return err("IO_ERROR", "The workspace folder could not be created");
      }
      const record = await readJson(recordFile, RecordSchema, null);
      if (!record.ok) return record;
      const isOurs = record.value?.path === path || found.isEmpty;
      if (found.isLink || !isOurs) {
        return err("FOLDER_NOT_TRUSTED", "The app did not make this folder");
      }
      const saved = await writeJson(recordFile, { path });
      return saved.ok ? ok(path) : saved;
    },
  };
}

/** Creates the folder when missing; null when there can be no folder here. */
async function inspect(path: string) {
  try {
    await mkdir(path, { recursive: true });
    const isLink = (await lstat(path)).isSymbolicLink();
    return { isLink, isEmpty: (await readdir(path)).length === 0 };
  } catch {
    return null;
  }
}
