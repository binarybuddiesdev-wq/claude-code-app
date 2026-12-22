import { useEffect, useState } from "react";
import { CopyButton, type Copy } from "../../ui/CopyButton";
import styles from "./chat.module.css";
import { highlight } from "./highlight";

export function CodeBlock(props: {
  readonly code: string;
  readonly language: string;
  readonly onCopy: Copy;
}) {
  const { code, language } = props;
  const [result, setResult] = useState<{ code: string; html: string } | null>(
    null,
  );

  // Highlighting loads a language file, so it arrives after the first paint.
  useEffect(() => {
    let isCurrent = true;
    void highlight(code, language).then((html) => {
      if (isCurrent && html !== null) setResult({ code, html });
    });
    return () => {
      isCurrent = false;
    };
  }, [code, language]);

  return (
    <div className={styles["code"]}>
      <div className={styles["codeHeader"]}>
        <span>{language}</span>
        <CopyButton text={code} label="Copy code" onCopy={props.onCopy} />
      </div>
      <pre>
        {result?.code === code ? (
          // S10: the one permitted use. highlight.js escapes the code it is given.
          <code dangerouslySetInnerHTML={{ __html: result.html }} />
        ) : (
          <code>{code}</code>
        )}
      </pre>
    </div>
  );
}
