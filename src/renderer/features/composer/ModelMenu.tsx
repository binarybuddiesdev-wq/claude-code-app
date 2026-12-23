import {
  EFFORT_LEVELS,
  type Catalog,
  type EffortChoice,
  type EffortLevel,
  type ModelChoice,
} from "../../../shared/chat";
import { Menu } from "../../ui/Menu";
import styles from "./composer.module.css";

/** The names are used until Claude Code reports its own, with versions. */
export const MODELS: readonly {
  readonly id: ModelChoice;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: "default", label: "Default", description: "" },
  {
    id: "fable",
    label: "Fable",
    description: "For your toughest challenges",
  },
  {
    id: "opus",
    label: "Opus",
    description: "For complex work and everyday tasks",
  },
  {
    id: "sonnet",
    label: "Sonnet",
    description: "Most efficient for simpler tasks",
  },
  { id: "haiku", label: "Haiku", description: "Fastest for quick answers" },
];

const EFFORT_NAMES: Readonly<Record<EffortLevel, string>> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

export function ModelMenu(props: {
  readonly model: ModelChoice;
  readonly effort: EffortChoice;
  readonly catalog: Catalog;
  readonly opens: "up" | "down";
  readonly onSelectModel: (model: ModelChoice) => void;
  readonly onSelectEffort: (effort: EffortChoice) => void;
}) {
  const { models, defaultModel, defaultEffort } = props.catalog;
  const listed = (value: string) => models.find((each) => each.value === value);
  const nameOf = (id: ModelChoice, label: string) => listed(id)?.name ?? label;

  const older = models.filter((each) => each.isOlder === true);
  const current = MODELS.find(({ id }) => id === props.model);
  const name =
    props.model === "default"
      ? (defaultModel ?? "Default")
      : nameOf(props.model, current?.label ?? props.model);
  const level = props.effort === "default" ? defaultEffort : props.effort;
  const levels =
    listed(props.model)?.effortLevels ??
    models.find((each) => each.name === name)?.effortLevels ??
    EFFORT_LEVELS;
  const choices: readonly EffortChoice[] = ["default", ...levels];

  return (
    <Menu
      label="Model"
      opens={props.opens}
      align="end"
      button={
        <>
          {name}{" "}
          {level !== undefined && (
            <span className={styles["effort"]}>{EFFORT_NAMES[level]}</span>
          )}
        </>
      }
      items={MODELS.map((each) => ({
        id: each.id,
        label: each.id === "default" ? "Default" : nameOf(each.id, each.label),
        description:
          each.id !== "default"
            ? each.description
            : defaultModel === undefined
              ? "The model Claude Code is set to use"
              : `${defaultModel}, as set in Claude Code`,
        isSelected: each.id === props.model,
        onSelect: () => {
          props.onSelectModel(each.id);
        },
      }))}
      submenus={[
        ...(levels.length === 0
          ? []
          : [
              {
                label: "Effort",
                value: level === undefined ? "Default" : EFFORT_NAMES[level],
                items: choices.map((choice) => ({
                  id: choice,
                  label:
                    choice === "default" ? "Default" : EFFORT_NAMES[choice],
                  isSelected: choice === props.effort,
                  onSelect: () => {
                    props.onSelectEffort(choice);
                  },
                })),
              },
            ]),
        ...(older.length === 0
          ? []
          : [
              {
                label: "More models",
                value: "",
                items: older.map((each) => ({
                  id: each.value,
                  label: each.name,
                  isSelected: each.value === props.model,
                  onSelect: () => {
                    props.onSelectModel(each.value);
                  },
                })),
              },
            ]),
      ]}
    />
  );
}
