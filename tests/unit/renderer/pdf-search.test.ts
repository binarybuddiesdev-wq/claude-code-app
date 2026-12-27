import { describe, expect, it } from "vitest";
import { findAll } from "../../../src/renderer/ui/find-all";
import {
  matchesIn,
  placeOf,
} from "../../../src/renderer/features/composer/pdf-search";

describe("search in a PDF (F7, S47)", () => {
  it("finds each place, whatever the case, without overlaps", () => {
    expect(findAll("Tea, TEA and tea", "tea")).toEqual([0, 5, 13]);
    expect(findAll("aaaa", "aa")).toEqual([0, 2]);
  });

  it("finds nothing for an empty query, and takes signs literally", () => {
    expect(findAll("abc", "")).toEqual([]);
    expect(findAll("a.c abc", "a.c")).toEqual([0]);
  });

  it("keeps places right after letters whose lower case is longer", () => {
    expect(findAll("İİ tea", "tea")).toEqual([3]);
  });

  it("stops at the most it may show", () => {
    expect(findAll("a".repeat(5_000), "a")).toHaveLength(1_000);
    expect(matchesIn(["a".repeat(900), "a".repeat(900)], "a")).toEqual([
      900, 100,
    ]);
  });

  it("says which page a match is on", () => {
    expect(placeOf([2, 0, 3], 0)).toEqual({ page: 1, at: 0 });
    expect(placeOf([2, 0, 3], 2)).toEqual({ page: 3, at: 0 });
    expect(placeOf([2, 0, 3], 4)).toEqual({ page: 3, at: 2 });
    expect(placeOf([], 0)).toBeUndefined();
  });
});
