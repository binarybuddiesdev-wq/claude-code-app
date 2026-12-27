import { useEffect, useState, type ReactNode } from "react";
import type { Result } from "../../../shared/errors";
import { CopyButton, type Copy } from "../../ui/CopyButton";
import { visible } from "../approvals/visible";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./made-files.module.css";

const REFUSED =
  "This file cannot be shown here. It has to be text, up to 200 KB, in the chat's folder.";

/** A text file as it is now, with line numbers (F47). Text only, never markup (S10). */
export function TextFileView(props: {
  readonly name: string;
  readonly toolUseId: string;
  readonly read: (toolUseId: string) => Promise<Result<{ content: string }>>;
  readonly onCopy: Copy;
  readonly close: ReactNode;
}) {
  const { toolUseId, read } = props;
  const [found, setFound] = useState<Result<{ content: string }>>();
  useEffect(() => {
    let isLeft = false;
    void read(toolUseId).then((result) => {
      if (!isLeft) setFound(result);
    });
    return () => {
      isLeft = true;
    };
  }, [toolUseId, read]);
  const content = found?.ok === true ? found.value.content : undefined;
  return (
    <>
      <header>
        <h2>{visible(props.name)}</h2>
        {content !== undefined && (
          <CopyButton text={content} label="Copy file" onCopy={props.onCopy} />
        )}
        {props.close}
      </header>
      {found?.ok === false && (
        <p role="alert">
          {found.error.code === "FILE_GONE"
            ? ERROR_MESSAGES.FILE_GONE
            : REFUSED}
        </p>
      )}
      {content !== undefined && <Numbered text={visible(content)} />}
    </>
  );
}

/** Two columns of text, so that copying by hand takes no numbers. */
function Numbered({ text }: { readonly text: string }) {
  const lines = text.replace(/\n$/, "").split("\n");
  return (
    <div className={styles["source"]} tabIndex={0}>
      <pre aria-hidden="true">{lines.map((_, at) => at + 1).join("\n")}</pre>
      <pre>{lines.join("\n")}</pre>
    </div>
  );
}
