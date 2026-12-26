import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SkillsOffer } from "../../src/renderer/features/plugins/SkillsOffer";
import { SkillsPanel } from "../../src/renderer/features/plugins/SkillsPanel";
import { createSkillsStore } from "../../src/renderer/stores/skills-store";
import { err } from "../../src/shared/errors";
import type { SkillsStatus } from "../../src/shared/skills";
import { FakeApi } from "../fakes/fake-api";

afterEach(cleanup);

const group = (name: string, isInstalled: boolean, isNew = false) => ({
  id: `${name}@anthropic-agent-skills`,
  name,
  description: `About ${name}`,
  isInstalled,
  isNew,
  isPlain: true,
});

async function show(status: SkillsStatus, part: "offer" | "panel" = "offer") {
  const api = new FakeApi();
  api.skillsStatus = status;
  const store = createSkillsStore(api);
  const onOpenLink = vi.fn();
  render(
    part === "offer" ? (
      <SkillsOffer store={store} onOpenLink={onOpenLink} />
    ) : (
      <SkillsPanel store={store} />
    ),
  );
  await act(async () => {
    await Promise.resolve();
  });
  return { api, onOpenLink, user: userEvent.setup() };
}

describe("Anthropic's skills (F40)", () => {
  const unasked = { choice: "unasked", hasGit: true, groups: [] } as const;

  it("offers once, and each button does its own thing", async () => {
    const { api, user } = await show(unasked);

    await user.click(screen.getByRole("button", { name: "Add skills" }));
    await user.click(screen.getByRole("button", { name: "Not now" }));

    expect(api.calls).toContain("skills.setUp");
    expect(api.calls).toContain("skills.decline");
  });

  it("can still stop updating when the list cannot be read", async () => {
    const { api, user } = await show(
      { choice: "on", hasGit: true, groups: [], isUnreadable: true },
      "panel",
    );

    await user.click(screen.getByRole("button", { name: "Stop updating" }));

    expect(api.calls).toContain("skills.decline");
  });

  it("shows why setting up failed, whatever was looked at meanwhile", async () => {
    const api = new FakeApi();
    api.skillsStatus = unasked;
    let fail: () => void = () => undefined;
    api.skills.setUp = () =>
      new Promise((resolve) => {
        fail = () => {
          resolve(err("CHANGE_FAILED", "no"));
        };
      });
    const store = createSkillsStore(api);
    render(<SkillsOffer store={store} onOpenLink={vi.fn()} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Add skills" }));
    await act(async () => {
      store.load();
      fail();
      await Promise.resolve();
    });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Claude Code could not do that",
    );
  });

  it("says Git is missing and where to get it", async () => {
    const { user, onOpenLink } = await show({ ...unasked, hasGit: false });

    expect(screen.getByRole("button", { name: "Add skills" })).toHaveProperty(
      "disabled",
      true,
    );
    await user.click(screen.getByRole("button", { name: "Get Git" }));
    expect(onOpenLink).toHaveBeenCalledWith(
      "https://git-scm.com/downloads/win",
    );
  });

  it("shows nothing once declined", async () => {
    await show({ choice: "declined", hasGit: true, groups: [] });

    expect(screen.queryByRole("region")).toBeNull();
  });

  it("offers a group published later", async () => {
    const { api, user } = await show({
      choice: "on",
      hasGit: true,
      groups: [group("docs", true), group("art", false, true)],
    });

    await user.click(screen.getByRole("button", { name: "Add art" }));

    expect(api.calls).toContain("skills.add art@anthropic-agent-skills");
    expect(screen.queryByText("About docs")).toBeNull();
  });

  it("lists the groups on the Plugins page and can stop updating", async () => {
    const { api, user } = await show(
      { choice: "on", hasGit: true, groups: [group("docs", true)] },
      "panel",
    );

    expect(screen.getByRole("region").textContent).toContain("Installed");
    await user.click(screen.getByRole("button", { name: "Stop updating" }));

    expect(api.calls).toContain("skills.decline");
  });
});
