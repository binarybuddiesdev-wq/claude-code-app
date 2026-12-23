import { ok, type Result } from "../../shared/errors";
import type { Project, ProjectDraft } from "../../shared/ipc";
import type { FolderStore, ProjectStore, StoredProject } from "../ports";

export class ProjectService {
  constructor(
    private readonly projects: ProjectStore,
    private readonly folders: FolderStore,
  ) {}

  /** Newest first. */
  async list(): Promise<Result<readonly Project[]>> {
    const all = await this.projects.list();
    if (!all.ok) return all;
    const sorted = [...all.value].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    return ok(await Promise.all(sorted.map((each) => this.shown(each))));
  }

  async save(draft: ProjectDraft): Promise<Result<Project>> {
    // Only a folder the dialog gave can be named (S16).
    if (draft.folderId !== null) {
      const folder = await this.folders.get(draft.folderId);
      if (!folder.ok) return folder;
    }
    const saved = await this.projects.save(draft);
    return saved.ok ? ok(await this.shown(saved.value)) : saved;
  }

  delete(projectId: string): Promise<Result<void>> {
    return this.projects.remove(projectId);
  }

  private async shown({ folderId, ...project }: StoredProject) {
    const found =
      folderId === null ? undefined : await this.folders.get(folderId);
    if (found?.ok !== true) return { ...project, folder: null };
    const { name, path, trusted } = found.value;
    return {
      ...project,
      folder: { folderId: found.value.folderId, name, path, trusted },
    };
  }
}
