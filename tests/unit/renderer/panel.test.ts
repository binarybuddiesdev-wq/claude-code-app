import { describe, expect, it } from "vitest";
import {
  closeTab,
  fileTab,
  openTab,
  MAX_TABS,
} from "../../../src/renderer/stores/panel";

const tab = (path: string) => fileTab(`t-${path}`, path);

describe("the tabs beside the chat (F47)", () => {
  it("adds a tab, shows it, and keeps one per file with the newest step", () => {
    const one = openTab(null, "c", tab("C:\\w\\a.ts"));
    const two = openTab(one, "c", tab("C:\\w\\b.ts"));
    const again = openTab(two, "c", fileTab("t9", "C:\\w\\a.ts"));

    expect(again.tabs.map((each) => each.name)).toEqual(["a.ts", "b.ts"]);
    expect(again.tabs[0]).toMatchObject({ toolUseId: "t9" });
    expect(again.active).toBe(again.tabs[0]?.key);
  });

  it("starts again for another chat", () => {
    const one = openTab(null, "c", tab("a"));

    expect(openTab(one, "d", tab("b")).tabs).toHaveLength(1);
  });

  it("keeps only so many, dropping the oldest", () => {
    let panel = openTab(null, "c", tab("0"));
    for (let count = 1; count <= MAX_TABS; count += 1) {
      panel = openTab(panel, "c", tab(String(count)));
    }

    expect(panel.tabs).toHaveLength(MAX_TABS);
    expect(panel.tabs[0]?.name).toBe("1");
  });

  it("closes the shown tab, shows its neighbour, and then nothing", () => {
    const two = openTab(openTab(null, "c", tab("a")), "c", tab("b"));
    const one = closeTab(two);

    expect(one?.active).toBe(one?.tabs[0]?.key);
    expect(one?.tabs.map((each) => each.name)).toEqual(["a"]);
    expect(one && closeTab(one)).toBeNull();
  });
});
