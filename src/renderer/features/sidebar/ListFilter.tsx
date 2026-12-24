import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { DEFAULT_VIEW, type ListView } from "./arrange";
import styles from "./sidebar.module.css";

const CHOICES = {
  status: {
    label: "Status",
    options: { active: "Active", archived: "Archived", all: "All" },
  },
  within: {
    label: "Last activity",
    options: {
      all: "All",
      "1": "1 day",
      "3": "3 days",
      "7": "7 days",
      "30": "30 days",
    },
  },
  scheduled: {
    label: "Scheduled",
    options: { shown: "Shown", hidden: "Hidden" },
  },
  group: {
    label: "Group by",
    options: { none: "None", date: "Date", project: "Project" },
  },
  sort: {
    label: "Sort by",
    options: {
      activity: "Last activity",
      created: "Created",
      name: "Name",
    },
  },
} as const satisfies Record<
  keyof ListView,
  { label: string; options: Record<string, string> }
>;

const KEYS = ["status", "within", "scheduled", "group", "sort"] as const;

export function ListFilter(props: {
  readonly view: ListView;
  readonly onChange: (view: ListView) => void;
  readonly onNewSection: () => void;
}) {
  const isFiltered = KEYS.some((key) => props.view[key] !== DEFAULT_VIEW[key]);
  return (
    <div className={styles[isFiltered ? "filtered" : "filter"]}>
      <Menu
        label="Filter and sort chats"
        buttonLabel="Filter and sort chats"
        button={<Icon name="filter" />}
        isFloating
        isBeside
        items={[]}
        submenus={KEYS.map((key) => {
          const { label, options } = CHOICES[key];
          const entries: readonly (readonly [string, string])[] =
            Object.entries(options);
          return {
            label,
            isSeparated: key === "group",
            value: entries.find(([id]) => id === props.view[key])?.[1] ?? "",
            items: entries.map(([id, name]) => ({
              id,
              label: name,
              isSelected: props.view[key] === id,
              onSelect: () => {
                props.onChange({ ...props.view, [key]: id });
              },
            })),
          };
        })}
        tail={[
          {
            id: "section",
            label: "New section",
            isAction: true,
            isSeparated: true,
            onSelect: props.onNewSection,
          },
        ]}
      />
    </div>
  );
}
