import { useState } from "react";
import { Icon } from "./icons";
import styles from "./copy-button.module.css";

export type Copy = (text: string) => Promise<boolean>;

export function CopyButton(props: {
  readonly text: string;
  readonly label: string;
  readonly onCopy: Copy;
}) {
  const [result, setResult] = useState<"" | "Copied" | "Copy failed">("");
  return (
    <button
      type="button"
      className={styles["button"]}
      aria-label={props.label}
      title={props.label}
      onClick={() => {
        void props.onCopy(props.text).then((isCopied) => {
          setResult(isCopied ? "Copied" : "Copy failed");
        });
      }}
    >
      <Icon name={result === "Copied" ? "check" : "copy"} />
      <span className={result === "Copy failed" ? "" : "visuallyHidden"}>
        {result}
      </span>
    </button>
  );
}
