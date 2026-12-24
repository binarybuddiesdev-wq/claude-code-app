import { z } from "zod";
import type { Result } from "../../shared/errors";
import { SectionSchema, type Section } from "../../shared/sections";
import type { SectionStore } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

type Sections = readonly Section[];

/** `sections.json` (02). */
export class FileSectionStore implements SectionStore {
  private readonly inTurn = createQueue();

  constructor(private readonly file: string) {}

  list(): Promise<Result<Sections>> {
    return this.inTurn(() => this.read());
  }

  change(
    update: (sections: Sections) => Result<Sections>,
  ): Promise<Result<void>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      const next = update(all.value);
      return next.ok ? writeJson(this.file, next.value) : next;
    });
  }

  private read(): Promise<Result<Sections>> {
    return readJson(this.file, z.array(SectionSchema), []);
  }
}
