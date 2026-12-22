import { basename } from "node:path";
import { ok, type Result } from "../../shared/errors";
import type { Folder } from "../../shared/ipc";
import type { Dialogs, FolderStore, StoredFolder } from "../ports";

const RECENT_LIMIT = 10;

const toFolder = ({ folderId, name, path, trusted }: StoredFolder): Folder => ({
  folderId,
  name,
  path,
  trusted,
});

export class FolderService {
  constructor(
    private readonly store: FolderStore,
    private readonly dialogs: Dialogs,
  ) {}

  /** The only way a new path enters the app (S16). */
  async pick(): Promise<Result<Folder | null>> {
    const path = await this.dialogs.pickFolder();
    if (path === null) return ok(null);
    const saved = await this.store.upsert(path, basename(path) || path);
    return saved.ok ? ok(toFolder(saved.value)) : saved;
  }

  async listRecent(): Promise<Result<readonly Folder[]>> {
    const all = await this.store.list();
    if (!all.ok) return all;
    const recent = [...all.value]
      .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
      .slice(0, RECENT_LIMIT);
    return ok(recent.map(toFolder));
  }

  async trust(folderId: string): Promise<Result<Folder>> {
    const saved = await this.store.setTrusted(folderId);
    return saved.ok ? ok(toFolder(saved.value)) : saved;
  }
}
