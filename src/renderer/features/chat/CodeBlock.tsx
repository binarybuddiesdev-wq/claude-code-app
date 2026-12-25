import { CodeText } from "../../ui/CodeText";
import { CopyButton, type Copy } from "../../ui/CopyButton";
import { useHighlighted } from "../../ui/use-highlighted";
import styles from "./chat.module.css";

export function CodeBlock(props: {
  readonly code: string;
  readonly language: string;
  readonly onCopy: Copy;
}) {
  const { code, language } = props;
  // Highlighting loads a language file, so it arrives after the first paint.
  const html = useHighlighted(code, language);

  return (
    <div className={`${styles["code"] ?? ""} syntax`}>
      <div className={styles["codeHeader"]}>
        <span>{language}</span>
        <CopyButton text={code} label="Copy code" onCopy={props.onCopy} />
      </div>
      <pre>
        <CodeText html={html} text={code} />
      </pre>
    </div>
  );
}
