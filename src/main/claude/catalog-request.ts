import type { Catalog } from "../../shared/chat";
import type { CliMessage } from "./protocol";

type Answer = Extract<CliMessage, { kind: "models" | "applied" }>;

/** Waits for both replies about one process, then builds the catalog. */
export class CatalogRequest {
  readonly result: Promise<Catalog>;
  private resolve: (catalog: Catalog) => void = () => undefined;
  private models: Extract<Answer, { kind: "models" }>["models"] | undefined;
  private commands: Catalog["commands"];
  private applied: Extract<Answer, { kind: "applied" }> | undefined;

  /** `isDefault` says which of the applied values were Claude Code's own choice. */
  constructor(
    private readonly isDefault: () => { model: boolean; effort: boolean },
  ) {
    this.result = new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  receive(answer: Answer): void {
    if (answer.kind === "models") {
      this.models = answer.models;
      this.commands = answer.skills;
    } else this.applied = answer;
    if (this.models !== undefined && this.applied !== undefined) this.finish();
  }

  /** Whatever has arrived; used when the process ends. */
  finish(): void {
    const models = this.models ?? [];
    const { model, effort } = this.isDefault();
    const name = models.find(
      (each) => each.resolved === this.applied?.model,
    )?.name;
    this.resolve({
      // Everything but the resolved id, which only names the default.
      models: models.map(({ value, name, effortLevels, isOlder }) => ({
        value,
        name,
        effortLevels,
        ...(isOlder === undefined ? {} : { isOlder }),
      })),
      ...(this.commands === undefined ? {} : { commands: this.commands }),
      ...(model && name !== undefined ? { defaultModel: name } : {}),
      ...(effort && this.applied?.effort !== undefined
        ? { defaultEffort: this.applied.effort }
        : {}),
    });
  }
}
