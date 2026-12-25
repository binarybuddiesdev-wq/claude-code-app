import { describe, expect, it } from "vitest";
import { DefaultSessionManager } from "../../../../src/main/claude/manager";
import type { SessionChat } from "../../../../src/main/ports";
import { FakeTimers } from "../../../fakes/fake-ports";
import { FakeLogger } from "../../../fakes/fake-logger";
import { FakeTransport, fakeTransports } from "../../../fakes/fake-transport";

const TEN_MINUTES = 600_000;

function setup() {
  const timers = new FakeTimers();
  const manager = new DefaultSessionManager(
    () => fakeTransports().factory,
    new FakeLogger(),
    timers,
  );
  const chat = (chatId: string): SessionChat => ({
    chatId,
    sessionId: chatId,
    cwd: "C:\\dev",
    isResume: false,
    addDir: undefined,
    mode: "auto",
    model: "default",
    effort: "default",
  });
  const open = (chatId: string) => manager.acquire(chat(chatId), "claude.exe");
  return { timers, manager, open };
}

describe("process limits (02 §3)", () => {
  it("stops a chat that has been idle for ten minutes", () => {
    const { manager, open, timers } = setup();
    open("a").warm();

    timers.advance(TEN_MINUTES - 1);
    expect(manager.find("a")).toBeDefined();

    timers.advance(1);
    expect(manager.find("a")).toBeUndefined();
  });

  it("never stops one that is mid-reply", () => {
    const { manager, open, timers } = setup();
    open("a").send({ text: "hi", images: [] });

    timers.advance(TEN_MINUTES * 3);

    expect(manager.find("a")).toBeDefined();
  });

  it("stops the one idle longest to start a fourth", () => {
    const { manager, open, timers } = setup();
    for (const id of ["a", "b", "c"]) {
      open(id);
      timers.advance(1000);
    }
    manager.find("a")?.send({ text: "hi", images: [] });

    open("d");

    expect(
      ["a", "b", "c", "d"].filter((id) => manager.find(id) !== undefined),
    ).toEqual(["a", "c", "d"]);
  });

  it("never idles out the one kept waiting", () => {
    const { manager, open, timers } = setup();
    manager.keep(["a"]);
    open("a").warm();

    timers.advance(TEN_MINUTES * 6);

    expect(manager.find("a")).toBeDefined();
  });

  it("does not count the one kept waiting among the three", () => {
    const { manager, open, timers } = setup();
    for (const id of ["a", "b", "c"]) {
      open(id);
      timers.advance(1000);
    }

    manager.keep(["spare"]);
    open("spare");

    expect(
      ["a", "b", "c", "spare"].filter((id) => manager.find(id) !== undefined),
    ).toEqual(["a", "b", "c", "spare"]);
  });

  it("counts it once it is taken, and keeps it over an older one", () => {
    const { manager, open, timers } = setup();
    manager.keep(["spare"]);
    open("spare");
    for (const id of ["a", "b", "c"]) {
      timers.advance(1000);
      open(id);
    }

    manager.keep([]);

    expect(
      ["spare", "a", "b", "c"].filter((id) => manager.find(id) !== undefined),
    ).toEqual(["spare", "b", "c"]);
  });

  it("gives a taken one a fresh ten minutes", () => {
    const { manager, open, timers } = setup();
    manager.keep(["spare"]);
    open("spare");
    timers.advance(TEN_MINUTES * 2);

    manager.keep([]);
    timers.advance(TEN_MINUTES - 1);
    expect(manager.find("spare")).toBeDefined();

    timers.advance(1);
    expect(manager.find("spare")).toBeUndefined();
  });

  it("leaves no timer behind when everything is disposed", async () => {
    const { manager, open, timers } = setup();
    open("a");

    await manager.disposeAll();

    expect(timers.pending).toBe(0);
  });
});

describe("quit (S22)", () => {
  it("waits for a process that is already being stopped", async () => {
    let finish = () => {};
    const manager = new DefaultSessionManager(
      () => (start) =>
        Object.assign(new FakeTransport(start), {
          kill: () =>
            new Promise<void>((resolve) => {
              finish = resolve;
            }),
        }),
      new FakeLogger(),
      new FakeTimers(),
    );
    manager
      .acquire(
        {
          chatId: "a",
          sessionId: "a",
          cwd: "C:\\dev",
          isResume: false,
          addDir: undefined,
          mode: "auto",
          model: "default",
          effort: "default",
        },
        "claude.exe",
      )
      .warm();
    void manager.release("a");
    let hasQuit = false;

    const quitting = manager.disposeAll().then(() => (hasQuit = true));
    await new Promise((resolve) => setImmediate(resolve));
    expect(hasQuit).toBe(false);
    finish();
    await quitting;
  });
});
