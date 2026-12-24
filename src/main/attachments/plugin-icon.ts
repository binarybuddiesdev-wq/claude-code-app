import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageType, pixelCount } from "./image-type";
import type { PluginIcon } from "../ports";

/** Where plugins keep an icon; the first one found is used. */
const PLACES = [
  ".claude-plugin/icon.png",
  ".assets/logo.png",
  "assets/app-icon.png",
  "assets/logo.png",
];
const MAX_BYTES = 512 * 1024;
/** A small file can declare a huge picture, which the page would have to hold. */
const MAX_PIXELS = 2048 * 2048;

/**
 * The size of a plain file inside `folder`. A link or junction on the way is refused: it
 * can lead outside the plugin, even to another computer.
 */
async function plainFileSize(folder: string, place: string) {
  let path = folder;
  let size: number | undefined;
  for (const part of place.split("/")) {
    path = join(path, part);
    const found = await lstat(path);
    if (found.isSymbolicLink()) return undefined;
    size = found.isFile() ? found.size : undefined;
  }
  return size;
}

/** A plugin is someone else's files: only a small, real PNG is taken. */
export const readPluginIcon: PluginIcon = async (folder) => {
  // A network address would be contacted just by looking.
  if (/^[\\/]{2}/.test(folder)) return undefined;
  for (const place of PLACES) {
    try {
      const size = await plainFileSize(folder, place);
      if (size === undefined || size > MAX_BYTES) continue;
      const bytes = await readFile(join(folder, place));
      const pixels = pixelCount(bytes);
      if (imageType(bytes) !== "image/png" || pixels === undefined) continue;
      if (pixels > MAX_PIXELS) continue;
      return `data:image/png;base64,${bytes.toString("base64")}`;
    } catch {
      // Not there: try the next place.
    }
  }
  return undefined;
};
