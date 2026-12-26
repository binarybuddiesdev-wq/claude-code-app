import { describe, expect, it } from "vitest";
import { menuTemplate } from "../../../../src/main/platform/menu";

const roles = (isPackaged: boolean) =>
  menuTemplate(isPackaged, () => undefined).flatMap((menu) =>
    Array.isArray(menu.submenu)
      ? menu.submenu.map((item) => item.role ?? item.accelerator)
      : [menu.role],
  );

describe("the hidden application menu (05 §7, S7)", () => {
  it("keeps only editing and zoom keys in the packaged app", () => {
    expect(roles(true)).toEqual([
      "editMenu",
      // Its own, so it goes back to the chosen text size and not to 100%.
      "CommandOrControl+0",
      "zoomIn",
      "zoomOut",
      "togglefullscreen",
    ]);
  });

  it("adds reload and developer tools while developing", () => {
    expect(roles(false)).toEqual(
      expect.arrayContaining(["reload", "toggleDevTools"]),
    );
  });
});
