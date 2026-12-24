import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageType } from "./image-type";
import type { PluginIcon } from "../ports";

/** Where plugins keep an icon; the first one found is used. */
const PLACES = [
  ".claude-plugin/icon.png",
  ".claude-plugin/icon.svg",
  ".assets/logo.png",
  "assets/app-icon.png",
  "assets/logo.png",
  "assets/logo.svg",
];
const MAX_BYTES = 512 * 1024;

/** A plugin is someone else's files: only a small, real image file is taken. */
export const readPluginIcon: PluginIcon = async (folder) => {
  for (const place of PLACES) {
    const file = join(folder, place);
    try {
      const found = await lstat(file);
      if (!found.isFile() || found.size > MAX_BYTES) continue;
      const bytes = await readFile(file);
      // An SVG drawn by <img> runs no script and loads nothing.
      const type = place.endsWith(".svg") ? "image/svg+xml" : imageType(bytes);
      if (type === undefined) continue;
      return `data:${type};base64,${bytes.toString("base64")}`;
    } catch {
      // Not there: try the next place.
    }
  }
  return undefined;
};
