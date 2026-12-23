import { expect, it } from "vitest";
import { byFamily } from "../../../src/renderer/features/composer/model-order";

it("groups older models by family, newest first (F15)", () => {
  const names = ["Sonnet 5", "Opus 4.8", "Fable 5", "Opus 5.5", "Opus 5"];

  expect(byFamily(names.map((name) => ({ name }))).map((m) => m.name)).toEqual([
    "Fable 5",
    "Opus 5.5",
    "Opus 5",
    "Opus 4.8",
    "Sonnet 5",
  ]);
});
