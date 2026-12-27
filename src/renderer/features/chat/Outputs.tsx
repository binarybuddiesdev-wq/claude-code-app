import type { ReactNode } from "react";
import type { Attachment } from "../../../shared/chat";
import { visible } from "../approvals/visible";
import styles from "./made-files.module.css";

export interface OutputsOf {
  /** Null: the app's own workspace. */
  readonly path: string | null;
  readonly isMemoryOn: boolean;
  /** Null: not known. */
  readonly connectors:
    readonly { readonly name: string; readonly status: string }[] | null;
  /** Every file Claude made in the chat, oldest first. */
  readonly made: readonly Attachment[];
  readonly onShow: (item: Attachment) => void;
}

const NEEDS: Readonly<Record<string, string>> = {
  "needs-auth": "Sign in",
  failed: "Failed",
};

/** What the chat works with and what came out of it (F48). */
export function Outputs({
  of,
  close,
}: {
  readonly of: OutputsOf;
  readonly close: ReactNode;
}) {
  const waiting = of.connectors?.filter((each) => each.status in NEEDS);
  // A file made again replaces the one of the same name.
  const made = [...new Map(of.made.map((each) => [each.name, each])).values()];
  return (
    <>
      <header>
        <h2>Environment and outputs</h2>
        {close}
      </header>
      <div className={styles["outputs"]}>
        <h3>Folder</h3>
        {of.path === null ? (
          <p>No folder chosen</p>
        ) : (
          <p>
            {visible(of.path.split(/[\\/]/).at(-1) ?? "")}
            <span>{visible(of.path)}</span>
          </p>
        )}
        <h3>Memory</h3>
        <p>{of.isMemoryOn ? "On" : "Off"}</p>
        <h3>Connectors needing attention</h3>
        {waiting === undefined ? (
          <p>Not known yet</p>
        ) : waiting.length === 0 ? (
          <p>None</p>
        ) : (
          <ul>
            {waiting.map((each) => (
              <li key={each.name}>
                {visible(each.name)}
                <span>{NEEDS[each.status]}</span>
              </li>
            ))}
          </ul>
        )}
        <h3>Files Claude made</h3>
        {made.length === 0 ? (
          <p>None yet</p>
        ) : (
          <ul>
            {made.map((each) => (
              <li key={each.attachmentId}>
                <button
                  type="button"
                  className={styles["open"]}
                  onClick={() => {
                    of.onShow(each);
                  }}
                >
                  {visible(each.name)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
