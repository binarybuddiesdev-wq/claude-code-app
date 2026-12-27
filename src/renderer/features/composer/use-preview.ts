import { useEffect, useState } from "react";
import type { AttachmentPreview } from "../../../shared/chat";
import type { Result } from "../../../shared/errors";

/** The preview of one file, once it has been read. */
export function usePreview(
  attachmentId: string,
  load: (attachmentId: string) => Promise<Result<AttachmentPreview>>,
): Result<AttachmentPreview> | undefined {
  const [preview, setPreview] = useState<Result<AttachmentPreview>>();
  useEffect(() => {
    let isOpen = true;
    void load(attachmentId).then((loaded) => {
      if (isOpen) setPreview(loaded);
    });
    return () => {
      isOpen = false;
    };
  }, [attachmentId, load]);
  return preview;
}
