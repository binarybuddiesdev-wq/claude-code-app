// @ts-check
// Builds vendor/python, the Python shipped with the app (S50): the embeddable package
// and the document libraries, each file pinned by SHA-256 in python-runtime.json.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import JSZip from "jszip";
import { z } from "zod";

const HOSTS = new Set(["www.python.org", "files.pythonhosted.org"]);
const LIBRARIES = "Lib/site-packages";
const Pinned = z.object({
  files: z.array(
    z.object({ url: z.string(), sha256: z.string(), into: z.string() }),
  ),
});

/**
 * @param {Uint8Array} bytes
 * @param {string} sha256
 */
export const isAsPinned = (bytes, sha256) =>
  createHash("sha256").update(bytes).digest("hex") === sha256;

/**
 * Where a zip entry goes; undefined for a folder, a wheel's `.data` (scripts and such,
 * which an installer would place) and anything that would leave `root`.
 * @param {string} root
 * @param {string} entry
 * @returns {string | undefined}
 */
export function targetOf(root, entry) {
  if (entry.endsWith("/") || entry.split("/")[0]?.endsWith(".data")) return;
  const path = resolve(root, entry);
  return path.startsWith(resolve(root) + sep) ? path : undefined;
}

/**
 * The embeddable package looks only where its `._pth` file says.
 * @param {string} pth
 */
export function pathsFor(pth) {
  if (pth.split(/\r?\n/).includes(LIBRARIES)) return pth;
  return pth.replace(/^\.$/m, `.\n${LIBRARIES}`);
}

/**
 * The pinned file, from the cache or the network.
 * @param {{ url: string; sha256: string }} file
 * @param {string} cache
 */
async function fetched({ url, sha256 }, cache) {
  const kept = join(cache, sha256);
  if (existsSync(kept)) {
    const bytes = await readFile(kept);
    if (isAsPinned(bytes, sha256)) return bytes;
  }
  const address = new URL(url);
  if (address.protocol !== "https:" || !HOSTS.has(address.hostname)) {
    throw new Error(`not an allowed source: ${url}`);
  }
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`${String(answer.status)} for ${url}`);
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (!isAsPinned(bytes, sha256)) {
    throw new Error(`the file differs from the pinned one: ${url}`);
  }
  await writeFile(kept, bytes);
  return bytes;
}

async function build() {
  const project = join(dirname(fileURLToPath(import.meta.url)), "..");
  const listed = await readFile(
    join(project, "scripts", "python-runtime.json"),
    "utf8",
  );
  const out = join(project, "vendor", "python");
  const cache = join(project, "vendor", "cache");
  // Made afresh every time, so nothing changed in it since is ever shipped.
  await rm(out, { recursive: true, force: true });
  await mkdir(cache, { recursive: true });
  const { files } = Pinned.parse(JSON.parse(listed));
  for (const file of files) {
    const zip = await JSZip.loadAsync(await fetched(file, cache));
    const root = join(out, file.into);
    for (const [name, entry] of Object.entries(zip.files)) {
      const path = targetOf(root, name);
      if (path === undefined) continue;
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, await entry.async("uint8array"));
    }
  }
  const pth = (await readdir(out)).find((name) => name.endsWith("._pth"));
  if (pth === undefined) throw new Error("no ._pth file in the Python package");
  await writeFile(
    join(out, pth),
    pathsFor(await readFile(join(out, pth), "utf8")),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await build();
}
