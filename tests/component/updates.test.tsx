import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import { err, ok } from "../../src/shared/errors";
import { FakeApi } from "../fakes/fake-api";

// jsdom computes no layout.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

beforeAll(async () => {
  await import("../../src/renderer/features/settings/SettingsDialog");
}, 30_000);

afterEach(() => {
  cleanup();
});

async function open(api = new FakeApi()) {
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  const check = () => {
    act(() => {
      store.showUpdates(true);
    });
  };
  return { api, user, check };
}

describe("updates the user chooses (F37)", () => {
  it("asks nothing until the user does", async () => {
    const { api, check } = await open();
    expect(api.calls.join()).not.toContain("updates.");

    check();

    expect(api.calls).toContain("updates.check");
    expect(await screen.findByText(/You have the newest version/)).toBeTruthy();
  });

  it("downloads and installs, each on its own click", async () => {
    const api = new FakeApi();
    api.latest = ok("1.1.0");
    const { user, check } = await open(api);
    check();

    expect(await screen.findByText(/Version 1.1.0 is available/)).toBeTruthy();
    expect(api.calls.join()).not.toContain("updates.download");
    await user.click(screen.getByRole("button", { name: "Download" }));
    await user.click(
      await screen.findByRole("button", { name: "Restart and install" }),
    );

    expect(api.calls).toContain("updates.install");
  });

  it("says when the check failed, and closes with Escape", async () => {
    const api = new FakeApi();
    api.latest = err("UPDATE_FAILED", "offline");
    const { user, check } = await open(api);
    check();

    expect(
      await screen.findByText(/The update could not be fetched/),
    ).toBeTruthy();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
