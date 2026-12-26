import type { AppError, Result } from "../../shared/errors";
import { ok } from "../../shared/errors";
import {
  AttachmentBytesRequestSchema,
  AttachmentCopyRequestSchema,
  AttachmentIdRequestSchema,
  AttachmentPathRequestSchema,
  CHANNELS,
  NoRequestSchema,
  type PickedAttachments,
} from "../../shared/ipc";
import type { Attachments, Dialogs } from "../ports";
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
    CHANNELS.attachmentsRemove,
    AttachmentIdRequestSchema,
    ({ attachmentId }) => {
      attachments.remove(attachmentId);
      return Promise.resolve(ok(undefined));
    },
  );
}
