import type { Folder } from "../../../shared/ipc";

/** What a form needs to name a folder. */
export interface FolderActions {
  readonly pick: () => Promise<Folder | null>;
  readonly trust: (folderId: string) => Promise<Folder | null>;
}
