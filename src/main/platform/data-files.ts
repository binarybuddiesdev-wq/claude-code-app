import { readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { err, ok } from "../../shared/errors";
import type { DataFiles } from "../ports";

export function createDataFiles(): DataFiles {
  return {
    async save(folder, name, text) {
      try {
        // "wx": an export never writes over a file that is there.
        await writeFile(join(folder, name), text, { flag: "wx" });
        return ok(undefined);
      } catch {
        return err("IO_ERROR", "The export could not be written");
      }
    },
    async write(path, text) {
      try {
        await writeFile(path, text);
        return ok(undefined);
      } catch {
        return err("IO_ERROR", "The export could not be written");
      }
    },
    async size(folder) {
      try {
        const entries = await readdir(folder, {
          recursive: true,
          withFileTypes: true,
        });
        const sizes = await Promise.all(
          entries
            .filter((entry) => entry.isFile())
            .map(async (entry) => {
              const found = await stat(join(entry.parentPath, entry.name));
              return found.size;
            }),
        );
        return ok(sizes.reduce((sum, size) => sum + size, 0));
      } catch (error: unknown) {
        const isMissing =
          error instanceof Error && "code" in error && error.code === "ENOENT";
        return isMissing
          ? ok(0)
          : err("IO_ERROR", "The size could not be read");
      }
    },
  };
}
