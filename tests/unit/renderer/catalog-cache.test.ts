import { expect, it } from "vitest";
import {
  readCatalog,
  writeCatalog,
} from "../../../src/renderer/stores/catalog-cache";

const kept = (value: string | null = null) => {
  let saved = value;
  return {
    getItem: () => saved,
    setItem: (_: string, next: string) => {
      saved = next;
    },
  };
};

it("gives back the list that was kept (F15)", () => {
  const keep = kept();
  const catalog = {
    models: [{ value: "opus", name: "Opus 5.6", effortLevels: [] }],
    defaultModel: "Opus 5.6",
  };

  writeCatalog(keep, catalog);

  expect(readCatalog(keep)).toEqual(catalog);
});

it("ignores a damaged or unexpected entry", () => {
  expect(readCatalog(kept("{"))).toBeUndefined();
  expect(readCatalog(kept('{"models":[{"value":1}]}'))).toBeUndefined();
  expect(readCatalog(kept())).toBeUndefined();
});
