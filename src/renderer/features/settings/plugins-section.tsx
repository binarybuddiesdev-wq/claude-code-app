import { useEffect, useState } from "react";
import { useSelector } from "../../stores/create-store";
import type { PluginStore } from "../../stores/plugin-store";
import { Icon } from "../../ui/icons";
import styles from "./settings.module.css";

const KINDS = ["All", "Plugins", "Connectors", "Skills"] as const;

/** What is in use, to glance at; changes are made on the Plugins page. */
export function PluginsSection(props: {
  readonly store: PluginStore;
  readonly onFindMore: () => void;
}) {
  const { store } = props;
  const installed = useSelector(store, (state) => state.installed);
  const reported = useSelector(store, (state) => state.reported);
  const [filter, setFilter] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("All");
  useEffect(() => {
    store.load();
  }, [store]);
  const items = [
    ...(installed ?? [])
      .filter((each) => each.isEnabled)
      .map((each) => ({ kind: "Plugins", name: each.name })),
    ...(reported?.connectors ?? []).map((each) => ({
      kind: "Connectors",
      name: each.name,
    })),
    ...(reported?.skills ?? []).map((each) => ({
      kind: "Skills",
      name: each.name,
    })),
  ].filter(
    (each) =>
      (kind === "All" || each.kind === kind) &&
      each.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className={styles["filters"]}>
        <input
          type="search"
          aria-label="Filter your plugins"
          placeholder="Filter your plugins"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
          }}
        />
        <div className={styles["segmented"]} role="group" aria-label="Kind">
          {KINDS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={each === kind}
              onClick={() => {
                setKind(each);
              }}
            >
              {each}
            </button>
          ))}
        </div>
      </div>
      <h3>Active</h3>
      {installed === null && reported === null && (
        <p role="status">Asking Claude Code…</p>
      )}
      <ul className={styles["items"]}>
        {items.map((each) => (
          <li key={`${each.kind} ${each.name}`}>
            <Icon name={each.kind === "Skills" ? "file" : "plug"} />
            <span>{each.name}</span>
            <small>{each.kind.slice(0, -1)}</small>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={styles["link"]}
        onClick={props.onFindMore}
      >
        Find and add more plugins →
      </button>
    </>
  );
}
