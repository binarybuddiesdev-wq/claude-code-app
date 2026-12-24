import { ok, type Result } from "../../shared/errors";
import type {
  ChatStore,
  Clock,
  DataFiles,
  Dialogs,
  ProjectStore,
  SectionStore,
} from "../ports";

export interface DataDependencies {
  readonly chats: ChatStore;
  readonly projects: ProjectStore;
  readonly sections: SectionStore;
  readonly dialogs: Dialogs;
  readonly files: DataFiles;
  readonly clock: Clock;
  /** Where chats and attachments are kept. */
  readonly folder: string;
}

/** The user's own data: a copy of it, and how much room it takes (F30). */
export class DataService {
  constructor(private readonly deps: DataDependencies) {}

  async export(): Promise<Result<{ isSaved: boolean }>> {
    const folder = await this.deps.dialogs.pickFolder();
    if (folder === null) return ok({ isSaved: false });
    const records = await this.deps.chats.list();
    if (!records.ok) return records;
    const projects = await this.deps.projects.list();
    if (!projects.ok) return projects;
    const sections = await this.deps.sections.list();
    if (!sections.ok) return sections;
    const chats = [];
    for (const record of records.value) {
      const events = await this.deps.chats.events(record.chatId);
      if (!events.ok) return events;
      const { title, createdAt, updatedAt, projectId, sectionId } = record;
      chats.push({
        title,
        createdAt,
        updatedAt,
        projectId,
        sectionId,
        events: events.value,
      });
    }
    const exportedAt = this.deps.clock.now().toISOString();
    const saved = await this.deps.files.save(
      folder,
      // Colons are not allowed in a Windows file name.
      `claude-code-app-export-${exportedAt.replaceAll(":", "-")}.json`,
      JSON.stringify(
        {
          exportedAt,
          projects: projects.value.map(({ projectId, name, instructions }) => ({
            projectId,
            name,
            instructions,
          })),
          sections: sections.value,
          chats,
        },
        null,
        2,
      ),
    );
    return saved.ok ? ok({ isSaved: true }) : saved;
  }

  size(): Promise<Result<number>> {
    return this.deps.files.size(this.deps.folder);
  }
}
