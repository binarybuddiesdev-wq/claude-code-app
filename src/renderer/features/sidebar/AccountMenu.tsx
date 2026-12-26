import type { Usage } from "../../../shared/ipc";
import { REPLY_LANGUAGES, type Preferences } from "../../../shared/preferences";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import styles from "./sidebar.module.css";

/** "14% · resets Sat" for the week, as the desktop app's menu says it. */
export function weekSummary(usage: Usage | null): string | undefined {
  const week = usage?.limits.find(
    (limit) => limit.kind === "weekly" && limit.scope === null,
  );
  if (week === undefined) return undefined;
  const percent = `${String(Math.round(week.percent))}%`;
  if (week.resetsAt === null) return percent;
  const day = new Intl.DateTimeFormat("en-US", { weekday: "short" });
  return `${percent} · resets ${day.format(new Date(week.resetsAt))}`;
}

export interface AccountMenuProps {
  readonly name: string;
  /** Heads the menu once known. */
  readonly email: string | null;
  readonly onOpenLink: (url: string) => void;
  readonly usage: Usage | null;
  /** Asks for the figures when the menu is opened. */
  readonly onLoadUsage: () => void;
  readonly onSettings: () => void;
  readonly onOpenData: () => void;
  readonly onCheckUpdates: () => void;
  readonly replyLanguage: Preferences["replyLanguage"];
  readonly onReplyLanguage: (language: Preferences["replyLanguage"]) => void;
}

export function AccountMenu({
  account,
}: {
  readonly account: AccountMenuProps;
}) {
  const name = account.name === "" ? "Claude Code App" : account.name;
  const summary = weekSummary(account.usage);
  return (
    <Menu
      label="Account"
      buttonLabel={name}
      opens="up"
      heading={account.email ?? name}
      triggerClass={styles["account"]}
      onOpen={account.onLoadUsage}
      button={
        <>
          <span className={styles["avatar"]} aria-hidden="true">
            {name.charAt(0).toUpperCase()}
          </span>
          <span className={styles["who"]}>
            {name}
            {account.usage?.plan != null && (
              <small>{` · ${account.usage.plan}`}</small>
            )}
          </span>
          <Icon name="chevronDown" />
        </>
      }
      items={[
        {
          id: "settings",
          label: "Settings",
          icon: <Icon name="gear" />,
          detail: "Ctrl+,",
          isAction: true,
          onSelect: account.onSettings,
        },
        {
          id: "usage",
          label: "Usage",
          icon: <Icon name="gauge" />,
          ...(summary === undefined ? {} : { detail: summary }),
          isAction: true,
          onSelect: account.onSettings,
        },
      ]}
      submenus={[
        {
          label: "Claude replies in",
          icon: <Icon name="globe" />,
          value: account.replyLanguage || "Default",
          items: (["", ...REPLY_LANGUAGES] as const).map((language) => ({
            id: language || "default",
            label: language || "Default",
            isSelected: language === account.replyLanguage,
            onSelect: () => {
              account.onReplyLanguage(language);
            },
          })),
        },
      ]}
      tail={[
        {
          id: "help",
          label: "Help",
          icon: <Icon name="help" />,
          isAction: true,
          onSelect: () => {
            account.onOpenLink("https://code.claude.com/docs");
          },
        },
        {
          id: "plans",
          label: "View all plans",
          icon: <Icon name="plans" />,
          isAction: true,
          isSeparated: true,
          onSelect: () => {
            account.onOpenLink("https://claude.ai/upgrade");
          },
        },
        {
          id: "updates",
          label: "Check for updates",
          icon: <Icon name="download" />,
          isAction: true,
          isSeparated: true,
          onSelect: account.onCheckUpdates,
        },
        {
          id: "data",
          label: "Open data folder",
          icon: <Icon name="folder" />,
          isAction: true,
          isSeparated: true,
          onSelect: account.onOpenData,
        },
      ]}
    />
  );
}
