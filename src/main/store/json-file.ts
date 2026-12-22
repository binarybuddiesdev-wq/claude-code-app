import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";

const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? String(error.code) : "unknown";

/** `fallback` when the file does not exist; IO_ERROR when it cannot be trusted. */
export async function readJson<T>(
  path: string,
  schema: z.ZodType<T>,
  fallback: T,
): Promise<Result<T>> {
  try {
    const content: unknown = JSON.parse(await readFile(path, "utf8"));
    const parsed = schema.safeParse(content);
    return parsed.success
      ? ok(parsed.data)
      : err("IO_ERROR", "A data file has an unexpected shape");
  } catch (error: unknown) {
    const code = errorCode(error);
    return code === "ENOENT"
      ? ok(fallback)
      : err("IO_ERROR", "A data file could not be read", code);
  }
}

/** Atomic: a crash leaves the old file or the new one, never half (02 §6). */
export async function writeJson(
  path: string,
  value: unknown,
): Promise<Result<void>> {
  try {
    await mkdir(dirname(path), { recursive: true });
    const temporary = `${path}.tmp`;
    await writeFile(temporary, JSON.stringify(value, null, 2), {
      flush: true,
    });
    await rename(temporary, path);
    return ok(undefined);
  } catch (error: unknown) {
    return err(
      "IO_ERROR",
      "A data file could not be written",
      errorCode(error),
    );
  }
}
