import { z } from "zod";
import {
  ModelChoiceSchema,
  PermissionModeSchema,
  type ModelChoice,
  type PermissionMode,
} from "../../shared/chat";
import type { Result } from "../../shared/errors";
import type { SettingsStore } from "../ports";
import { readJson, writeJson } from "./json-file";

const SettingsSchema = z.object({
  mode: PermissionModeSchema.default("auto"),
  model: ModelChoiceSchema.default("default"),
});
type Settings = z.infer<typeof SettingsSchema>;

const DEFAULTS: Settings = { mode: "auto", model: "default" };
/** For a file that cannot be read: the mode that asks most. */
const CAUTIOUS: Settings = { mode: "manual", model: "default" };

export class FileSettingsStore implements SettingsStore {
  constructor(private readonly path: string) {}

  async getMode(): Promise<PermissionMode> {
    return (await this.read()).mode;
  }

  async getModel(): Promise<ModelChoice> {
    return (await this.read()).model;
  }

  async setMode(mode: PermissionMode): Promise<Result<void>> {
    return writeJson(this.path, { ...(await this.read()), mode });
  }

  async setModel(model: ModelChoice): Promise<Result<void>> {
    return writeJson(this.path, { ...(await this.read()), model });
  }

  private async read(): Promise<Settings> {
    const read = await readJson(this.path, SettingsSchema, DEFAULTS);
    return read.ok ? read.value : CAUTIOUS;
  }
}
