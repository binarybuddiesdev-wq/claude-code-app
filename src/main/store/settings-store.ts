import { z } from "zod";
import { PermissionModeSchema, type PermissionMode } from "../../shared/chat";
import type { Result } from "../../shared/errors";
import type { SettingsStore } from "../ports";
import { readJson, writeJson } from "./json-file";

const SettingsSchema = z.object({ mode: PermissionModeSchema });
const DEFAULTS: z.infer<typeof SettingsSchema> = { mode: "auto" };

export class FileSettingsStore implements SettingsStore {
  constructor(private readonly path: string) {}

  async getMode(): Promise<PermissionMode> {
    const read = await readJson(this.path, SettingsSchema, DEFAULTS);
    return read.ok ? read.value.mode : "manual";
  }

  setMode(mode: PermissionMode): Promise<Result<void>> {
    return writeJson(this.path, { mode });
  }
}
