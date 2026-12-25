import { isValidElement, memo, useMemo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Copy } from "../../ui/CopyButton";
import { CodeBlock } from "./CodeBlock";

const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

interface MarkdownProps {
  readonly text: string;
  readonly onOpenLink: (url: string) => void;
  readonly onCopy: Copy;
}

/** Assistant prose. No `rehype-raw`: HTML in a reply stays text (S10). */
export const Markdown = memo(function Markdown(props: MarkdownProps) {
  const { onOpenLink, onCopy } = props;
  // Stable while the text streams, or every code block would remount on each frame.
  const components = useMemo(
    () => markdownComponents(onOpenLink, onCopy),
    [onOpenLink, onCopy],
  );
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {props.text}
    </ReactMarkdown>
  );
});

function markdownComponents(
  onOpenLink: (url: string) => void,
  onCopy: Copy,
): Components {
  const link = (url: string, children: ReactNode) => (
    <a
      href={url}
      title={url}
      onClick={(event) => {
        // S12: the window never navigates; main opens the browser.
        event.preventDefault();
        onOpenLink(url);
      }}
    >
      {children}
    </a>
  );
  return {
    a: ({ href = "", children }) =>
      isWebUrl(href) ? link(href, children) : <span>{children}</span>,
    // S11: nothing remote is loaded.
    img: ({ src, alt }) =>
      typeof src === "string" && isWebUrl(src) ? (
        link(src, src)
      ) : (
        <span>{alt}</span>
      ),
    table: ({ children }) => (
      <div className="table-scroll">
        <table>{children}</table>
      </div>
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
          onCopy={onCopy}
        />
      );
    },
  };
}
