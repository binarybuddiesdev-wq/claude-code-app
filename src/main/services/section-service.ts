import { err, ok, type Result } from "../../shared/errors";
import type { SectionDraft } from "../../shared/ipc";
import { sectionNameProblem, type Section } from "../../shared/sections";
import type { SectionStore } from "../ports";
import type { ChatHistory } from "./chat-history";

const unknownSection = () => err("NOT_FOUND", "No such section");

/** The user's own headings in the sidebar, and which chat is under which (F32). */
export class SectionService {
  constructor(
    private readonly sections: SectionStore,
    private readonly history: ChatHistory,
  ) {}

  list(): Promise<Result<readonly Section[]>> {
    return this.sections.list();
  }

  async save({ sectionId, name }: SectionDraft): Promise<Result<Section>> {
    const section = { sectionId: sectionId ?? crypto.randomUUID(), name };
    const saved = await this.sections.change((all) => {
      const problem = sectionNameProblem(name, sectionId, all);
      if (problem !== undefined) return err("INVALID_REQUEST", problem);
      if (sectionId === null) return ok([...all, section]);
      return all.some((each) => each.sectionId === sectionId)
        ? ok(all.map((each) => (each.sectionId === sectionId ? section : each)))
        : unknownSection();
    });
    return saved.ok ? ok(section) : saved;
  }

  /** One place up or down; at the end of the list nothing changes. */
  move(sectionId: string, by: -1 | 1): Promise<Result<void>> {
    return this.sections.change((all) => {
      const from = all.findIndex((each) => each.sectionId === sectionId);
      const moved = all[from];
      if (moved === undefined) return unknownSection();
      const to = Math.max(from + by, 0);
      return ok(all.toSpliced(from, 1).toSpliced(to, 0, moved));
    });
  }

  /** Its chats keep the id, which then counts as no section (02). */
  remove(sectionId: string): Promise<Result<void>> {
    return this.sections.change((all) => {
      const others = all.filter((each) => each.sectionId !== sectionId);
      return others.length === all.length ? unknownSection() : ok(others);
    });
  }

  /** Null takes the chat out of its section. */
  async put(chatId: string, sectionId: string | null): Promise<Result<void>> {
    if (sectionId !== null) {
      const all = await this.sections.list();
      if (!all.ok) return all;
      if (!all.value.some((each) => each.sectionId === sectionId)) {
        return unknownSection();
      }
    }
    return this.history.setSection(chatId, sectionId);
  }
}
