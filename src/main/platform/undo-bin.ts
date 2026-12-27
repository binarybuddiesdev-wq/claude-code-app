import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import type { Bin, Clock } from "../ports";

/**
 * The Recycle Bin takes a whole folder of copies, named by when they were made. `staging`
 * is a folder of the app's own, where each is put together.
 */
export function createUndoBin(
  staging: string,
  trash: (path: string) => Promise<boolean>,
  clock: Clock,
): Bin {
  return {
    async keepCopy(folder, paths) {
      if (paths.length === 0) return true;
      const stamp = clock.now().toISOString().replaceAll(":", ".");
      const kept = join(staging, `Before undo ${stamp}`);
      try {
        for (const path of paths) {
          const name = relative(folder, path);
          if (isAbsolute(name) || name.startsWith("..")) return false;
          await mkdir(dirname(join(kept, name)), { recursive: true });
          await copyFile(path, join(kept, name));
        }
        if (await trash(kept)) return true;
      } catch {
        // Nothing of the user's was touched; the half-made copy goes below.
      }
      await rm(kept, { recursive: true, force: true });
      return false;
    },
  };
}
