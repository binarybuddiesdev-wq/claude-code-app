import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { UndoService } from "../../../../src/main/services/undo-service";
import type { ChatEvent } from "../../../../src/shared/chat";
import { err, ok } from "../../../../src/shared/errors";
import { FakeTextFiles, FakeTimers } from "../../../fakes/fake-ports";

const cwd = resolve("work");
const a = resolve(cwd, "a.ts");
const b = resolve(cwd, "new.ts");
const said = (checkpoint: string): ChatEvent => ({
  kind: "user_message",
  text: "go",
  checkpoint,
});
const left = (
  checkpoint: string,
  files: Record<string, string>,
): ChatEvent => ({
  kind: "files_left",
  checkpoint,
  files: Object.entries(files).map(([path, sha256]) => ({ path, sha256 })),
});

function set(events: readonly ChatEvent[]) {
  const files = new FakeTextFiles();
  const done: string[] = [];
  const state: {
    changed: readonly string[];
    isBinFull: boolean;
    isRewindRefused?: boolean;
    isSilent?: boolean;
  } = {
    changed: [a, b],
    isBinFull: false,
  };
  const timers = new FakeTimers();
  const undo = new UndoService({
    chats: {
      whileIdle: (_chatId, work) =>
        work({
          cwd,
          events,
          rewind: (checkpoint, isDryRun) => {
            if (state.isSilent) return new Promise(() => {});
            if (!isDryRun && state.isRewindRefused) {
              return Promise.resolve(err("IO_ERROR", "no"));
            }
            if (!isDryRun) done.push(`rewind ${checkpoint}`);
            return Promise.resolve(ok(state.changed));
          },
          abandon: () => {
            done.push("abandon");
          },
          undone: (checkpoint) => {
            done.push(`undone ${checkpoint}`);
          },
        }),
    },
    files,
    bin: {
      keepCopy: (_folder, paths) => {
        done.push(`copy ${paths.join()}`);
        return Promise.resolve(!state.isBinFull);
      },
    },
    timers,
  });
  return { undo, files, done, state, timers };
}

const turn = [said("u1"), left("u1", { [a]: "A1", [b]: "B1" })];

describe("undo (F49)", () => {
  it("says which files would change, and changes nothing", async () => {
    const { undo, files, done } = set(turn);
    files.digests.set(a, "A1").set(b, "B1");

    expect(await undo.preview("c", "u1")).toEqual(
      ok({ files: ["a.ts", "new.ts"], blocked: [] }),
    );
    expect(done).toEqual([]);
  });

  it("puts copies of the current versions in the Recycle Bin, then rewinds", async () => {
    const { undo, files, done } = set(turn);
    files.digests.set(a, "A1").set(b, "B1");

    expect(await undo.run("c", "u1")).toEqual(ok(undefined));

    expect(done).toEqual([`copy ${a},${b}`, "rewind u1", "undone u1"]);
  });

  it.each([
    [
      "was changed since",
      [
        [a, "mine"],
        [b, "B1"],
      ],
    ],
    ["was removed since", [[b, "B1"]]],
  ] as const)("touches nothing when a file %s", async (_, now) => {
    const { undo, files, done } = set(turn);
    for (const [path, digest] of now) files.digests.set(path, digest);

    expect(await undo.preview("c", "u1")).toMatchObject({
      value: { blocked: ["a.ts"] },
    });
    expect(await undo.run("c", "u1")).toMatchObject({
      error: { code: "FILES_CHANGED" },
    });
    expect(done).toEqual([]);
  });

  it("touches nothing for a file it has no record of", async () => {
    const { undo, files, done } = set([said("u1"), left("u1", { [a]: "A1" })]);
    files.digests.set(a, "A1").set(b, "B1");

    expect((await undo.run("c", "u1")).ok).toBe(false);
    expect(done).toEqual([]);
  });

  it("touches nothing outside the folder or through a link", async () => {
    const { undo, files, done } = set(turn);
    files.isRefused = true;

    expect((await undo.run("c", "u1")).ok).toBe(false);
    expect(done).toEqual([]);
  });

  it("takes the latest record of a file across later turns", async () => {
    const { undo, files, state } = set([
      ...turn,
      said("u2"),
      left("u2", { [a]: "A2" }),
    ]);
    files.digests.set(a, "A2").set(b, "B1");
    state.changed = [a, b];

    expect(await undo.run("c", "u1")).toEqual(ok(undefined));
  });

  it("does not count the records of turns already undone", async () => {
    const { undo, files, state } = set([
      said("u1"),
      left("u1", { [a]: "A1" }),
      said("u2"),
      left("u2", { [a]: "A2" }),
      { kind: "files_undone", checkpoint: "u2" },
    ]);
    files.digests.set(a, "A1");
    state.changed = [a];

    expect(await undo.run("c", "u1")).toEqual(ok(undefined));
  });

  it.each([
    ["a message the chat does not have", turn, "u9"],
    [
      "a turn already undone",
      [...turn, { kind: "files_undone" as const, checkpoint: "u1" }],
      "u1",
    ],
  ])("refuses %s", async (_, events, checkpoint) => {
    const { undo, done } = set(events);

    expect((await undo.run("c", checkpoint)).ok).toBe(false);
    expect(done).toEqual([]);
  });

  it("stops when no copy can be put in the Recycle Bin", async () => {
    const { undo, files, done, state } = set(turn);
    files.digests.set(a, "A1").set(b, "B1");
    state.isBinFull = true;

    expect((await undo.run("c", "u1")).ok).toBe(false);
    expect(done).toEqual([`copy ${a},${b}`]);
  });

  it("undoes a turn made after an undo", async () => {
    const { undo, files, state } = set([
      said("u1"),
      left("u1", { [a]: "A1" }),
      { kind: "files_undone", checkpoint: "u1" },
      said("u3"),
      left("u3", { [a]: "A3" }),
    ]);
    files.digests.set(a, "A3");
    state.changed = [a];

    expect(await undo.run("c", "u3")).toEqual(ok(undefined));
  });

  it("checks a recorded file that Claude Code leaves out of its list", async () => {
    const { undo, files, done, state } = set(turn);
    files.digests.set(a, "A1").set(b, "mine");
    state.changed = [a];

    expect(await undo.run("c", "u1")).toMatchObject({
      error: { code: "FILES_CHANGED" },
    });
    expect(done).toEqual([]);
  });

  it("says so when the rewind fails, and does not call it undone", async () => {
    const { undo, files, done, state } = set(turn);
    files.digests.set(a, "A1").set(b, "B1");
    state.isRewindRefused = true;

    expect(await undo.run("c", "u1")).toMatchObject({
      error: { code: "UNDO_FAILED" },
    });
    expect(done).not.toContain("undone u1");
  });

  it("ends a process that never answers, even the first question", async () => {
    const { undo, done, state, timers } = set(turn);
    state.isSilent = true;

    const asked = undo.preview("c", "u1");
    timers.advance(60_000);

    // Not "the copies are in the Recycle Bin": none were made.
    expect(await asked).toMatchObject({ error: { code: "IO_ERROR" } });
    expect(done).toEqual(["abandon"]);
  });

  it("passes on that the chat is busy", async () => {
    const undo = new UndoService({
      chats: {
        whileIdle: () => Promise.resolve(err("SESSION_BUSY", "busy")),
      },
      files: new FakeTextFiles(),
      bin: { keepCopy: () => Promise.resolve(true) },
      timers: new FakeTimers(),
    });

    expect(await undo.run("c", "u1")).toMatchObject({
      error: { code: "SESSION_BUSY" },
    });
  });
});
