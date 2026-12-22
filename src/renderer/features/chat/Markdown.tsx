import { isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Copy } from "../../ui/CopyButton";
import { CodeBlock } from "./CodeBlock";

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

/** Assistant prose. No `rehype-raw`: HTML in a reply stays text (S10). */
export function Markdown(props: {
  readonly text: string;
  readonly onOpenLink: (url: string) => void;
  readonly onCopy: Copy;
}) {
  const link = (url: string, children: ReactNode) => (
    <a
      href={url}
      title={url}
      onClick={(event) => {
        // S12: the window never navigates; main opens the browser.
        event.preventDefault();
        props.onOpenLink(url);
      }}
    >
      {children}
    </a>
  );
  const components: Components = {
    a: ({ href = "", children }) =>
      isWebUrl(href) ? link(href, children) : <span>{children}</span>,
    // S11: nothing remote is loaded.
    img: ({ src, alt }) =>
      typeof src === "string" && isWebUrl(src) ? (
        link(src, src)
      ) : (
        <span>{alt}</span>
      ),
    pre: ({ children }) => {
      if (
        !isValidElement<{ className?: string; children?: ReactNode }>(children)
      ) {
        return <pre>{children}</pre>;
      }
      const { className = "", children: code } = children.props;
      return (
        <CodeBlock
          code={typeof code === "string" ? code : ""}
          language={/language-(\S+)/.exec(className)?.[1] ?? ""}
          onCopy={props.onCopy}
        />
      );
    },
  };
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {props.text}
    </ReactMarkdown>
  );
}
