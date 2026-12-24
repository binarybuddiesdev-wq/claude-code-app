import { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";
import { FolderSchema } from "../../shared/ipc";
import type { Clock, FolderStore, StoredFolder } from "../ports";
import { readJson, writeJson } from "./json-file";

const FoldersSchema = z.array(
  FolderSchema.unwrap().extend({
    lastUsedAt: z.string(),
    isRemoved: z.boolean().optional(),
  }),
);
type Folders = readonly StoredFolder[];

/** `folders.json` (02 §6). */
export class FileFolderStore implements FolderStore {
  /** Writes run one after another, so none overwrites another's change. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    private readonly clock: Clock,
  ) {}

  list(): Promise<Result<Folders>> {
    return readJson(this.file, FoldersSchema, []);
  }

  async get(folderId: string): Promise<Result<StoredFolder>> {
    const all = await this.list();
    if (!all.ok) return all;
    const found = all.value.find((folder) => folder.folderId === folderId);
    return found ? ok(found) : err("NOT_FOUND", "No such folder");
  }

  upsert(path: string, name: string): Promise<Result<StoredFolder>> {
    return this.change((all) => {
      // Windows paths ignore case.
      const old = all.find(
        (folder) => folder.path.toLowerCase() === path.toLowerCase(),
      );
      return {
        folderId: old?.folderId ?? crypto.randomUUID(),
        path,
        name,
        // Removing it took the trust back: adding it again asks again (S29).
        trusted: old?.isRemoved === true ? false : (old?.trusted ?? false),
        lastUsedAt: this.clock.now().toISOString(),
      };
    });
  }

  setTrusted(folderId: string): Promise<Result<StoredFolder>> {
    return this.change((all) => {
      const old = all.find((folder) => folder.folderId === folderId);
      return old === undefined ? undefined : { ...old, trusted: true };
    });
  }

  setRemoved(folderId: string): Promise<Result<StoredFolder>> {
    return this.change((all) => {
      const old = all.find((folder) => folder.folderId === folderId);
      return old === undefined ? undefined : { ...old, isRemoved: true };
    });
  }

  /** Reads, replaces or adds one folder, and saves. */
  private change(
    update: (all: Folders) => StoredFolder | undefined,
  ): Promise<Result<StoredFolder>> {
    const next = this.queue.then(async (): Promise<Result<StoredFolder>> => {
      const all = await this.list();
      if (!all.ok) return all;
      const folder = update(all.value);
      if (folder === undefined) return err("NOT_FOUND", "No such folder");
      const others = all.value.filter(
        (other) => other.folderId !== folder.folderId,
      );
      const saved = await writeJson(this.file, [...others, folder]);
      return saved.ok ? ok(folder) : saved;
    });
    this.queue = next;
    return next;
  }
}
