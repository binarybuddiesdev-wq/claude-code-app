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

const CONTEXT = 3;
/** A replace-all can multiply a file; past this only the two texts are compared. */
const LARGEST = 400_000;

/** The file before and after the edit, when it holds the text to be replaced. */
function applied(
  content: string,
  from: string,
  to: string,
  isEvery: boolean,
): { readonly before: string; readonly after: string } | undefined {
  const [before, old, now] = [content, from, to].map((each) =>
    each.replaceAll("\r\n", "\n"),
  );
  if (before === undefined || old === undefined || now === undefined) {
    return undefined;
  }
  // Only line endings differ: the two texts as sent are what shows that.
  if (old === "" || old === now || !before.includes(old)) return undefined;
  const times = isEvery ? before.split(old).length - 1 : 1;
  if (before.length + times * (now.length - old.length) > LARGEST) {
    return undefined;
  }
  // A function, so that "$" in the new text stays as written.
  const after = isEvery
    ? before.replaceAll(old, () => now)
    : before.replace(old, () => now);
  return { before, after };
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

  // The file name stands out; the whole path is there to be read (S25).
  // Split before escaping, as an escape has a "\" of its own.
  const whole = text(props.input["file_path"]);
  const at = Math.max(whole.lastIndexOf("/"), whole.lastIndexOf("\\"), -1) + 1;
  const path = (
    <pre className={styles["path"]}>
      {visible(whole.slice(0, at))}
      <strong>{visible(whole.slice(at))}</strong>
    </pre>
  );
  if (loaded === undefined) return path;
  const file = text(props.input["file_path"]);
  if (props.toolName === "Edit") {
    const before = text(props.input["old_string"]);
    const after = text(props.input["new_string"]);
    const { content } = loaded;
    const inFile =
      typeof content === "string"
        ? applied(content, before, after, props.input["replace_all"] === true)
        : undefined;
    return (
      <>
        {path}
        {inFile === undefined ? (
          <DiffView
            path={file}
            before={before}
            after={after}
            firstLine={undefined}
          />
        ) : (
          <DiffView path={file} {...inFile} firstLine={1} context={CONTEXT} />
        )}
      </>
    );
  }
  const after = text(props.input["content"]);
  return (
    <>
      {path}
      {loaded.content === undefined && (
        <p className={styles["note"]}>
          The current file cannot be shown, so this is only the new content.
        </p>
      )}
      <DiffView
        path={file}
        before={loaded.content ?? ""}
        after={after}
        firstLine={1}
      />
    </>
  );
}
