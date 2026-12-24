import { expect, it } from "vitest";
import { CatalogRequest } from "../../../../src/main/claude/catalog-request";

it("keeps which models are older, and names the default (F10)", async () => {
  const request = new CatalogRequest(() => ({ model: true, effort: false }));

  const commands = [{ name: "deploy", description: "Ships it" }];
  request.receive({
    kind: "models",
    skills: commands,
    models: [
      { value: "opus", name: "Opus 9", resolved: "o-9", effortLevels: [] },
      {
        value: "o-8",
        name: "Opus 8",
        resolved: undefined,
        effortLevels: [],
        isOlder: true,
      },
    ],
  });
  request.receive({ kind: "applied", model: "o-9" });

  expect(await request.result).toEqual({
    models: [
      { value: "opus", name: "Opus 9", effortLevels: [] },
      {
        value: "o-8",
        name: "Opus 8",
        effortLevels: [],
        isOlder: true,
      },
    ],
    defaultModel: "Opus 9",
    commands,
  });
});
