// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { handleSingleKey } from "../../src/renderer/app/single-key";

const press = (key: string, target: Element = document.body) => {
  const event = new KeyboardEvent("keydown", { key, cancelable: true });
  Object.defineProperty(event, "target", { value: target });
  handleSingleKey(event);
  return event;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("single-key shortcuts (F13)", () => {
  it("moves typing to the message box", () => {
    document.body.innerHTML = "<textarea></textarea>";
    press("a");
    expect(document.activeElement?.tagName).toBe("TEXTAREA");
  });

  it('goes to the search box on "/" and keeps the slash out of it', () => {
    document.body.innerHTML = '<input type="search"><textarea></textarea>';
    expect(press("/").defaultPrevented).toBe(true);
    expect(document.activeElement?.tagName).toBe("INPUT");
  });

  it("leaves keys alone in a field, a dialog, or with Ctrl", () => {
    document.body.innerHTML = "<input><textarea></textarea>";
    press("a", document.querySelector("input") ?? document.body);
    press(" ");
    handleSingleKey(new KeyboardEvent("keydown", { key: "a", ctrlKey: true }));
    document.body.insertAdjacentHTML("beforeend", '<div aria-modal="true">');
    press("a");
    expect(document.activeElement).toBe(document.body);
  });
});
