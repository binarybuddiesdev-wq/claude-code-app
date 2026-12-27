import type { AppError, Result } from "../../shared/errors";
import { err, ok } from "../../shared/errors";
import {
  AttachmentBytesRequestSchema,
  AttachmentCopyRequestSchema,
  AttachmentIdRequestSchema,
  AttachmentPathRequestSchema,
  CHANNELS,
  MadeFileRequestSchema,
  NoRequestSchema,
  type PickedAttachments,
} from "../../shared/ipc";
import type { Attachments, Dialogs, Shell } from "../ports";
import type { Handle } from "./register";

async function pickAll(
  attachments: Attachments,
  dialogs: Dialogs,
): Promise<Result<PickedAttachments>> {
  const added = [];
  const errors: AppError[] = [];
  // One at a time, so the limit counts them in order.
  for (const path of await dialogs.pickFiles()) {
    const result = await attachments.add({ path });
    if (result.ok) added.push(result.value);
    else errors.push(result.error);
  }
  return ok({ added, errors });
}

export function registerAttachmentChannels(
  handle: Handle,
  attachments: Attachments,
  dialogs: Dialogs,
  shell: Pick<Shell, "showFile" | "openFile">,
): void {
  handle(CHANNELS.attachmentsPick, NoRequestSchema, () =>
    pickAll(attachments, dialogs),
  );
  handle(CHANNELS.attachmentsAddPath, AttachmentPathRequestSchema, (source) =>
    attachments.add(source),
  );
  handle(CHANNELS.attachmentsAddBytes, AttachmentBytesRequestSchema, (source) =>
    attachments.add(source),
  );
  handle(
    CHANNELS.attachmentsPreview,
    AttachmentCopyRequestSchema,
    ({ attachmentId, chatId }) => attachments.preview(attachmentId, chatId),
  );
  handle(
    CHANNELS.attachmentsSave,
    AttachmentCopyRequestSchema,
    ({ attachmentId, chatId }) =>
      attachments.save(
        attachmentId,
        (name) => dialogs.pickSaveTarget(name),
        chatId,
      ),
  );
  handle(
    CHANNELS.attachmentsReveal,
    MadeFileRequestSchema,
    async ({ attachmentId, chatId }) => {
      // The path comes from the app's own record, never from the window (S49).
      const found = await attachments.origin(chatId, attachmentId);
      if (!found.ok) return found;
      await shell.showFile(found.value);
      return ok(undefined);
    },
  );
  handle(
    CHANNELS.attachmentsOpen,
    MadeFileRequestSchema,
    async ({ attachmentId, chatId }) => {
      const found = await attachments.openable(chatId, attachmentId);
      if (!found.ok) return found;
      return (await shell.openFile(found.value))
        ? ok(undefined)
        : err("OPEN_FAILED", "Windows could not open the file");
    },
  );
  handle(
    CHANNELS.attachmentsRemove,
    AttachmentIdRequestSchema,
    ({ attachmentId }) => {
      attachments.remove(attachmentId);
      return Promise.resolve(ok(undefined));
    },
  );
}
