import { useState } from "react";
import type { PluginAddition, PluginChange } from "../../../shared/ipc";
import { useSelector } from "../../stores/create-store";
import type { PluginStore } from "../../stores/plugin-store";
import { Dialog } from "../../ui/Dialog";
import { Menu } from "../../ui/Menu";
import { ERROR_MESSAGES } from "../health/error-messages";
import { AddDialog } from "./AddDialog";
import { ConnectorRows, DiscoverCards, InstalledRows, SkillRows } from "./rows";
import styles from "./plugins.module.css";

const TABS = [
  { id: "plugins", label: "Plugins" },
  { id: "connectors", label: "Connectors" },
  { id: "skills", label: "Skills" },
] as const;
type Tab = (typeof TABS)[number]["id"];
const SHOWN = 5;

/** Grey bars in the shape of rows, while the first answer is on its way. */
function Loading() {
  return (
    <div role="status" aria-label="Asking Claude Code">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className={styles["skeleton"]} />
      ))}
    </div>
  );
}

/** F20. */
export function PluginsPage({ store }: { readonly store: PluginStore }) {
  const installed = useSelector(store, (state) => state.installed);
  const discover = useSelector(store, (state) => state.discover);
  const isUpdating = useSelector(store, (state) => state.isUpdating);
  const reported = useSelector(store, (state) => state.reported);
  const query = useSelector(store, (state) => state.query);
  const busy = useSelector(store, (state) => state.busy);
  const error = useSelector(store, (state) => state.error);
  const [tab, setTab] = useState<Tab>("plugins");
  const [isAll, setAll] = useState(false);
  /** A change that is asked about first. */
  const [asked, setAsked] = useState<PluginChange | null>(null);
  const [adding, setAdding] = useState<PluginAddition["kind"] | null>(null);
  const onChange = (change: PluginChange) => {
    const { action } = change;
    const isAsked =
      action === "install" || action === "uninstall" || action === "remove";
    if (isAsked) setAsked(change);
    else store.change(change);
  };
  const wanted = query.trim().toLowerCase();
  const matches = (item: { readonly name: string }) =>
    item.name.toLowerCase().includes(wanted);
  return (
    <main className={styles["page"]} data-scroll>
      <div className={styles["column"]}>
        <div className={styles["heading"]}>
          <h1>Plugins</h1>
          {isUpdating && <span className={styles["updating"]}>Updating…</span>}
          <div className={styles["tools"]}>
            <button type="button" onClick={store.load}>
              Refresh
            </button>
            <Menu
              label="Add"
              align="end"
              button="Add"
              items={[
                {
                  id: "connector",
                  label: "Connector…",
                  isAction: true,
                  onSelect: () => {
                    setAdding("connector");
                  },
                },
                {
                  id: "marketplace",
                  label: "Plugin marketplace…",
                  isAction: true,
                  onSelect: () => {
                    setAdding("marketplace");
                  },
                },
              ]}
            />
          </div>
        </div>
        <input
          type="search"
          className={styles["search"]}
          aria-label="Search"
          placeholder="Search"
          value={query}
          onChange={(event) => {
            store.search(event.target.value);
          }}
        />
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
        {error !== null && (
          <p role="alert" className={styles["error"]}>
            {ERROR_MESSAGES[error]}
          </p>
        )}
        {tab === "plugins" && (
          <>
            <h2>Installed</h2>
            {installed === null ? (
              <Loading />
            ) : (
              <InstalledRows
                // A short list first, so what can be installed is in reach.
                plugins={installed
                  .filter(matches)
                  .slice(0, isAll || wanted !== "" ? undefined : SHOWN)}
                busy={busy}
                onChange={onChange}
              />
            )}
            {wanted === "" && (installed?.length ?? 0) > SHOWN && (
              <button
                type="button"
                className={styles["more"]}
                aria-expanded={isAll}
                onClick={() => {
                  setAll(!isAll);
                }}
              >
                {isAll ? "Show fewer" : `Show all ${String(installed?.length)}`}
              </button>
            )}
            <h2>Discover</h2>
            {discover === null ? (
              <Loading />
            ) : (
              <DiscoverCards
                plugins={discover}
                busy={busy}
                onChange={onChange}
              />
            )}
          </>
        )}
        {tab === "connectors" &&
          (reported === null ? (
            <Loading />
          ) : (
            <ConnectorRows
              connectors={reported.connectors.filter(matches)}
              busy={busy}
              onChange={onChange}
            />
          ))}
        {tab === "skills" &&
          (reported === null ? (
            <Loading />
          ) : (
            <SkillRows skills={reported.skills.filter(matches)} />
          ))}
      </div>
      {asked !== null && (
        <Dialog
          title={asked.action === "install" ? "Install plugin?" : "Remove it?"}
          confirm={asked.action === "install" ? "Install" : "Remove"}
          isEscapable
          onConfirm={() => {
            store.change(asked);
            setAsked(null);
          }}
          onCancel={() => {
            setAsked(null);
          }}
        >
          <p>
            {asked.action === "install"
              ? `${asked.id} can add commands, hooks and servers that run code on this PC. Install it only if you trust where it comes from.`
              : `${asked.id} is removed from Claude Code, here and in the terminal.`}
          </p>
        </Dialog>
      )}
      {adding !== null && (
        <AddDialog
          kind={adding}
          onAdd={store.add}
          onClose={() => {
            setAdding(null);
          }}
        />
      )}
    </main>
  );
}
