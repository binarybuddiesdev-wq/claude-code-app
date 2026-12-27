import { join } from "node:path";

/** The Python shipped with the app (S50); undefined when this build has none. */
export function bundledPython(
  where: {
    readonly isPackaged: boolean;
    readonly resourcesPath: string;
    readonly appPath: string;
  },
  exists: (path: string) => boolean,
): string | undefined {
  const folder = where.isPackaged
    ? join(where.resourcesPath, "python")
    : join(where.appPath, "vendor", "python");
  const path = join(folder, "python.exe");
  return exists(path) ? path : undefined;
}
