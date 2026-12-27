import { useState } from "react";
import { createPortal } from "react-dom";
import type {
  Attachment,
  AttachmentPreview as Preview,
} from "../../../shared/chat";
import type { Result } from "../../../shared/errors";
import { AttachmentPreview } from "../composer/AttachmentPreview";
import { Attachments } from "../composer/Attachments";

export interface SentFileActions {
  readonly load: (attachmentId: string) => Promise<Result<Preview>>;
  readonly save: (attachmentId: string) => Promise<Result<void>>;
  /** The next three only for a file Claude made (F41). */
  readonly show: (item: Attachment) => void;
  readonly open: (attachmentId: string) => Promise<Result<void>>;
  readonly reveal: (attachmentId: string) => Promise<Result<void>>;
}

/** The tiles of a message already sent; a click previews the chat's copy (F7). */
export function SentFiles(props: {
  readonly items: readonly Attachment[];
  readonly actions: SentFileActions;
}) {
  const [opened, setOpened] = useState<Attachment | null>(null);
  const { load, save } = props.actions;
  return (
    <>
      {/* No `load`: a sent file is read only when it is clicked. */}
      <Attachments items={props.items} onOpen={setOpened} />
      {opened !== null &&
        // Outside the list, whose off-screen rows would clip a window over the app.
        createPortal(
          <AttachmentPreview
            item={opened}
            load={load}
            save={save}
            onClose={() => {
              setOpened(null);
            }}
          />,
          document.body,
        )}
    </>
  );
}
