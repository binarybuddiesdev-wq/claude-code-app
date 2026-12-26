import { z } from "zod";
import type { Result } from "../../shared/errors";
import type { SkillsRecord, SkillsStore } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

const Schema = z.object({
  choice: z.enum(["unasked", "declined", "on"]),
  offered: z.array(z.string()),
  checkedAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
const NEW: SkillsRecord = { choice: "unasked", offered: [] };

export class FileSkillsStore implements SkillsStore {
  private readonly inTurn = createQueue();

  constructor(private readonly path: string) {}

  get(): Promise<SkillsRecord> {
    return this.inTurn(() => this.read());
  }

  save(part: Partial<SkillsRecord>): Promise<Result<void>> {
    return this.inTurn(async () =>
      writeJson(this.path, { ...(await this.read()), ...part }),
    );
  }

  private async read(): Promise<SkillsRecord> {
    const read = await readJson(this.path, Schema, NEW);
    // A file that cannot be read must not start a download.
    return read.ok ? read.value : { choice: "declined", offered: [] };
  }
}
