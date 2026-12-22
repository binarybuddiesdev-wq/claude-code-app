import type { ModelChoice } from "../../../shared/chat";
import { Menu } from "../../ui/Menu";

/** No version numbers: the CLI's alias picks the version. */
const MODELS: readonly {
  readonly id: ModelChoice;
  readonly label: string;
  readonly description: string;
}[] = [
  {
    id: "default",
    label: "Default",
    description: "The model Claude Code is set to use",
  },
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

export function ModelMenu(props: {
  readonly model: ModelChoice;
  readonly opens: "up" | "down";
  readonly onSelect: (model: ModelChoice) => void;
}) {
  return (
    <Menu
      label="Model"
      opens={props.opens}
      align="end"
      button={MODELS.find(({ id }) => id === props.model)?.label}
      items={MODELS.map((each) => ({
        id: each.id,
        label: each.label,
        description: each.description,
        isSelected: each.id === props.model,
        onSelect: () => {
          props.onSelect(each.id);
        },
      }))}
    />
  );
}
