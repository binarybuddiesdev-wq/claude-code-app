import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import { visible } from "../approvals/visible";
import styles from "./chat.module.css";

type Tool = Extract<Item, { kind: "tool" }>;

/** One tool run, folded to "Used Bash" until opened (F3). All of it is plain text. */
export function ActivityStep({ item }: { readonly item: Tool }) {
  const { result } = item;
  return (
    <details className={styles["step"]}>
      <summary>
        Used {visible(item.toolName)}
        {result?.denied === true && " · Denied"}
        {result?.isError === true && !result.denied && " · Failed"}
        <Icon name="chevronDown" />
      </summary>
      <pre>{visible(JSON.stringify(item.input, null, 2))}</pre>
      {result !== undefined && result.content !== "" && (
        <pre>{visible(result.content)}</pre>
      )}
    </details>
  );
}
