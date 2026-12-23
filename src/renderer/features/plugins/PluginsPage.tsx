import { useState } from "react";
import type { Result } from "../../../shared/errors";
import type { Inventory } from "../../../shared/ipc";
import { ERROR_MESSAGES } from "../health/error-messages";
import styles from "./plugins.module.css";

const TABS = [
  { id: "plugins", label: "Plugins" },
  { id: "connectors", label: "Connectors" },
  { id: "skills", label: "Skills" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const STATUS: Readonly<Record<string, string>> = {
  connected: "Connected",
  pending: "Connecting",
  "needs-auth": "Needs sign-in",
  failed: "Failed",
  disabled: "Off",
};

function rows(inventory: Inventory, tab: Tab) {
  switch (tab) {
    case "plugins":
      return inventory.plugins.map((plugin) => ({
        name: plugin.name,
        detail: [plugin.source, plugin.version].filter(Boolean).join(" · "),
        state: plugin.isEnabled ? "On" : "Off",
      }));
    case "connectors":
      return inventory.connectors.map((connector) => ({
        name: connector.name,
        detail: "",
        state: STATUS[connector.status] ?? connector.status,
      }));
    case "skills":
      return inventory.skills.map((skill) => ({
        name: skill.name,
        detail: skill.description,
        state: "",
      }));
  }
}

/** F20: what is installed, to look at. */
export function PluginsPage(props: {
  readonly inventory: Result<Inventory> | null;
  readonly onRefresh: () => void;
}) {
  const [tab, setTab] = useState<Tab>("plugins");
  const [query, setQuery] = useState("");
  const { inventory } = props;
  const all = inventory?.ok === true ? rows(inventory.value, tab) : [];
  const wanted = query.trim().toLowerCase();
  const shown = all.filter((row) => row.name.toLowerCase().includes(wanted));
  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <div className={styles["heading"]}>
          <h1>Plugins</h1>
          <button type="button" onClick={props.onRefresh}>
            Refresh
          </button>
        </div>
        <div className={styles["bar"]}>
          <div role="tablist" className={styles["tabs"]}>
            {TABS.map((each) => (
              <button
                key={each.id}
                type="button"
                role="tab"
                aria-selected={each.id === tab}
                onClick={() => {
                  setTab(each.id);
                }}
              >
                {each.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Filter by name"
            placeholder="Filter"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        {inventory === null && (
          <p role="status" className={styles["empty"]}>
            Asking Claude Code…
          </p>
        )}
        {inventory?.ok === false && (
          <p role="alert" className={styles["empty"]}>
            {ERROR_MESSAGES[inventory.error.code]}
          </p>
        )}
        <ul className={styles["rows"]}>
          {shown.map((row) => (
            <li key={row.name}>
              <div>
                <strong>{row.name}</strong>
                {row.detail !== "" && (
                  <span title={row.detail}>{row.detail}</span>
                )}
              </div>
              <em>{row.state}</em>
            </li>
          ))}
        </ul>
        {inventory?.ok === true && shown.length === 0 && (
          <p className={styles["empty"]}>Nothing to show</p>
        )}
        <p className={styles["note"]}>
          Add, remove or sign in to these with Claude Code in a terminal.
        </p>
      </div>
    </main>
  );
}
