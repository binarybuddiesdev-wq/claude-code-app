import { useEffect, useState } from "react";
import { DiffView } from "./DiffView";
import styles from "./approvals.module.css";
import { visible } from "./visible";

/** Null: no file yet. Undefined: it cannot be shown. */
export type ReadFile = (
  requestId: string,
) => Promise<string | null | undefined>;

interface Loaded {
  readonly content: string | null | undefined;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** The line `part` starts on, when the file holds it. */
function lineOf(content: string, part: string): number | undefined {
  const normal = content.replaceAll("\r\n", "\n");
  const at = normal.indexOf(part.replaceAll("\r\n", "\n"));
  return part === "" || at === -1
    ? undefined
    : normal.slice(0, at).split("\n").length;
}

/** What a Write or an Edit would change (F4). `onReady` once all of it is shown. */
export function FileChange(props: {
  readonly requestId: string;
  readonly toolName: "Write" | "Edit";
  readonly input: Readonly<Record<string, unknown>>;
  readonly readFile: ReadFile;
  readonly onReady: () => void;
}) {
  const { requestId, readFile, onReady } = props;
  const [loaded, setLoaded] = useState<Loaded>();

  useEffect(() => {
    let isGone = false;
    void readFile(requestId).then((content) => {
      if (isGone) return;
      setLoaded({ content });
      onReady();
    });
    return () => {
      isGone = true;
    };
  }, [requestId, readFile, onReady]);

  const path = (
    <pre className={styles["block"]}>
      {visible(text(props.input["file_path"]))}
    </pre>
  );
  if (props.toolName === "Edit") {
    const before = text(props.input["old_string"]);
    const content = loaded?.content;
    return (
      <>
        {path}
        <DiffView
          before={before}
          after={text(props.input["new_string"])}
          firstLine={
            typeof content === "string" ? lineOf(content, before) : undefined
          }
        />
      </>
    );
  }
  if (loaded === undefined) return path;
  const after = text(props.input["content"]);
  return (
    <>
      {path}
      {loaded.content === undefined && (
        <p className={styles["note"]}>
          The current file cannot be shown, so this is only the new content.
        </p>
      )}
      <DiffView before={loaded.content ?? ""} after={after} firstLine={1} />
    </>
  );
}
