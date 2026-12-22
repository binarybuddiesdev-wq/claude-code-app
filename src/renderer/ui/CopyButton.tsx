import { useState } from "react";

export type Copy = (text: string) => Promise<boolean>;

export function CopyButton(props: {
  readonly text: string;
  readonly label: string;
  readonly onCopy: Copy;
}) {
  const [result, setResult] = useState("Copy");
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={() => {
        void props.onCopy(props.text).then((isCopied) => {
          setResult(isCopied ? "Copied" : "Copy failed");
        });
      }}
    >
      {result}
    </button>
  );
}
