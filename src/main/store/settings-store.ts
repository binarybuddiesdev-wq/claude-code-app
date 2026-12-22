import { z } from "zod";
import {
  EffortChoiceSchema,
  ModelChoiceSchema,
  PermissionModeSchema,
  type EffortChoice,
  type ModelChoice,
  type PermissionMode,
} from "../../shared/chat";
import type { Result } from "../../shared/errors";
import type { Settings, SettingsStore } from "../ports";
import { readJson, writeJson } from "./json-file";

const SettingsSchema = z.object({
  mode: PermissionModeSchema.default("auto"),
  model: ModelChoiceSchema.default("default"),
  effort: EffortChoiceSchema.default("default"),
});
const DEFAULTS: Settings = {
  mode: "auto",
  model: "default",
  effort: "default",
};
/** For a file that cannot be read: the mode that asks most. */
const CAUTIOUS: Settings = { ...DEFAULTS, mode: "manual" };

export class FileSettingsStore implements SettingsStore {
  /** One read or write at a time, so no change is lost and none is read too early. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly path: string) {}

  get(): Promise<Settings> {
    return this.inTurn(() => this.read());
  }

  setMode(mode: PermissionMode): Promise<Result<void>> {
    return this.change({ mode });
  }

  setModel(model: ModelChoice): Promise<Result<void>> {
    return this.change({ model });
  }

  setEffort(effort: EffortChoice): Promise<Result<void>> {
    return this.change({ effort });
  }

  private change(part: Partial<Settings>): Promise<Result<void>> {
    return this.inTurn(async () =>
      writeJson(this.path, { ...(await this.read()), ...part }),
    );
  }

  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    // readJson and writeJson report failures as values, so the chain never breaks.
    const next = this.last.then(task);
    this.last = next;
    return next;
  }

  private async read(): Promise<Settings> {
    const read = await readJson(this.path, SettingsSchema, DEFAULTS);
    return read.ok ? read.value : CAUTIOUS;
  }
}
