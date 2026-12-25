import {
  CHANNELS,
  FolderIdRequestSchema,
  NoRequestSchema,
} from "../../shared/ipc";
import type { FolderService } from "../services/folder-service";
import type { Handle } from "./register";

export function registerFolderChannels(
  handle: Handle,
  folders: FolderService,
  onRemoved: (folderId: string) => Promise<void>,
): void {
  handle(CHANNELS.foldersPick, NoRequestSchema, () => folders.pick());
  handle(CHANNELS.foldersListRecent, NoRequestSchema, () =>
    folders.listRecent(),
  );
  handle(CHANNELS.foldersTrust, FolderIdRequestSchema, ({ folderId }) =>
    folders.trust(folderId),
  );
  handle(CHANNELS.foldersList, NoRequestSchema, () => folders.list());
  handle(CHANNELS.foldersRemove, FolderIdRequestSchema, async (request) => {
    const removed = await folders.remove(request.folderId);
    if (removed.ok) await onRemoved(request.folderId);
    return removed;
  });
}
