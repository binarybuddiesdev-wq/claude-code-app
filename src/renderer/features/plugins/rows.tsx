import type {
  DiscoverList,
  InstalledList,
  PluginChange,
  Reported,
} from "../../../shared/ipc";
import { Menu } from "../../ui/Menu";
import toggle from "../../ui/switch.module.css";
import styles from "./plugins.module.css";

interface Changing {
  readonly busy: string | null;
  readonly onChange: (change: PluginChange) => void;
}

const STATUS: Readonly<Record<string, string>> = {
  connected: "Connected",
  pending: "Connecting",
  "needs-auth": "Needs sign-in",
  failed: "Failed",
  disabled: "Off",
};

const Tile = (props: {
  readonly name: string;
  readonly icon?: string | undefined;
}) => (
  <span className={styles["tile"]} aria-hidden="true">
    {props.icon === undefined ? (
      props.name.slice(0, 1).toUpperCase()
    ) : (
      <img src={props.icon} alt="" />
    )}
  </span>
);

const Text = (props: { readonly name: string; readonly detail: string }) => (
  <div className={styles["text"]}>
    <strong>{props.name}</strong>
    <span title={props.detail}>{props.detail}</span>
  </div>
);

const Empty = () => <p className={styles["empty"]}>Nothing to show</p>;

export function InstalledRows({
  plugins,
  busy,
  onChange,
}: Changing & { readonly plugins: InstalledList }) {
  if (plugins.length === 0) return <Empty />;
  return (
    <ul className={styles["rows"]}>
      {plugins.map((plugin) => {
        const { id, name, source, version, isEnabled, canChange } = plugin;
        return (
          <li key={id}>
            <Tile name={name} icon={plugin.icon} />
            <Text name={name} detail={`${source} · ${version}`} />
            {busy === id && <em role="status">Working…</em>}
            {canChange ? (
              <>
                <input
                  type="checkbox"
                  role="switch"
                  className={toggle["switch"]}
                  aria-label={`${name} is on`}
                  checked={isEnabled}
                  disabled={busy !== null}
                  onChange={() => {
                    const action = isEnabled ? "disable" : "enable";
                    onChange({ kind: "plugin", action, id });
                  }}
                />
                <Menu
                  label={`${name} menu`}
                  buttonLabel={`${name} menu`}
                  button="⋯"
                  items={(["update", "uninstall"] as const).map((action) => ({
                    id: action,
                    label: action === "update" ? "Update" : "Uninstall",
                    isAction: true,
                    onSelect: () => {
                      onChange({ kind: "plugin", action, id });
                    },
                  }))}
                />
              </>
            ) : (
              <em>{isEnabled ? "On, managed" : "Off, managed"}</em>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function DiscoverCards({
  plugins,
  busy,
  onChange,
}: Changing & { readonly plugins: DiscoverList }) {
  if (plugins.length === 0) return <Empty />;
  return (
    <ul className={styles["cards"]}>
      {plugins.map(({ id, name, description, source, installs }) => (
        <li key={id}>
          <Tile name={name} />
          <div className={styles["text"]}>
            <strong>{name}</strong>
            <span title={description}>{description}</span>
            <span>
              {source} · {installs.toLocaleString()} installs
            </span>
          </div>
          <button
            type="button"
            aria-label={`Install ${name}`}
            disabled={busy !== null}
            onClick={() => {
              onChange({ kind: "plugin", action: "install", id });
            }}
          >
            {busy === id ? "Installing…" : "Install"}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ConnectorRows({
  connectors,
  busy,
  onChange,
}: Changing & { readonly connectors: Reported["connectors"] }) {
  if (connectors.length === 0) return <Empty />;
  return (
    <ul className={styles["rows"]}>
      {connectors.map(({ name, status, canRemove }) => (
        <li key={name}>
          <Tile name={name.replace("claude.ai ", "")} />
          <Text name={name} detail={STATUS[status] ?? status} />
          {busy === name && <em role="status">Working…</em>}
          {status === "needs-auth" && (
            <button
              type="button"
              aria-label={`Sign in to ${name}`}
              disabled={busy !== null}
              onClick={() => {
                onChange({ kind: "connector", action: "login", id: name });
              }}
            >
              Sign in
            </button>
          )}
          {canRemove && (
            <button
              type="button"
              aria-label={`Remove ${name}`}
              disabled={busy !== null}
              onClick={() => {
                onChange({ kind: "connector", action: "remove", id: name });
              }}
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SkillRows({ skills }: { readonly skills: Reported["skills"] }) {
  if (skills.length === 0) return <Empty />;
  return (
    <ul className={styles["rows"]}>
      {skills.map(({ name, description }) => (
        <li key={name}>
          <Tile name={name} />
          <Text name={name} detail={description} />
        </li>
      ))}
    </ul>
  );
}
