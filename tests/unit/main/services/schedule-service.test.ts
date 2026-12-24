import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nextRun } from "../../../../src/main/services/next-run";
import { ScheduleService } from "../../../../src/main/services/schedule-service";
import { FileScheduleStore } from "../../../../src/main/store/schedule-store";
import { err, ok } from "../../../../src/shared/errors";
import { FakeFolderStore, FakeTimers } from "../../../fakes/fake-ports";

const draft = {
  taskId: null,
  name: "Brief",
  prompt: "Summarise",
  folderId: null,
  every: "daily" as const,
  time: "09:00",
  weekday: 1,
  isOn: true,
};
// Local times, as the schedule is written in them. 2026-12-23 is a Wednesday.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute);

describe("next run (F21)", () => {
  it.each([
    ["daily", at(23, 8), at(23, 9)],
    ["daily", at(23, 9), at(24, 9)],
    ["hourly", at(23, 8, 30), at(23, 9)],
    ["weekly", at(23, 8), at(28, 9)],
    ["weekly", at(28, 9), new Date(2027, 0, 4, 9)],
  ] as const)("%s after %s", (every, after, expected) => {
    expect(nextRun({ every, time: "09:00", weekday: 1 }, after)).toEqual(
      expected,
    );
  });
});

async function setup() {
  let now = at(23, 8);
  const ran: string[] = [];
  const busy = new Set<string>();
  const answer = ok({ chatId: "33333333-3333-4333-8333-333333333333" });
  let failure: ReturnType<typeof err> | undefined;
  const during = { run: () => Promise.resolve() };
  const store = new FileScheduleStore(
    join(mkdtempSync(join(tmpdir(), "schedules-")), "schedules.json"),
  );
  const timers = new FakeTimers();
  const service = new ScheduleService({
    store,
    folders: new FakeFolderStore(),
    timers,
    clock: { now: () => now },
    chats: {
      isBusy: (id) => busy.has(id),
      run: async (_folder, prompt) => {
        ran.push(prompt);
        await during.run();
        return failure ?? answer;
      },
    },
  });
  await service.save(draft);
  const task = async () => {
    const all = await store.list();
    const found = all.ok ? all.value[0] : undefined;
    if (found === undefined) throw new Error("no task");
    return found;
  };
  return {
    service,
    store,
    during,
    ran,
    busy,
    task,
    goTo: (time: Date) => {
      now = time;
    },
    fail: () => {
      failure = err("FOLDER_NOT_TRUSTED", "no");
    },
    chatId: "33333333-3333-4333-8333-333333333333",
  };
}

describe("scheduled messages (F21)", () => {
  it("sends nothing when the next time cannot be written", async () => {
    const { service, store, ran } = await setup();
    const saved = await store.list();
    const taskId = saved.ok ? (saved.value[0]?.taskId ?? "") : "";
    store.update = () => Promise.resolve(err("IO_ERROR", "disk full"));

    const run = await service.run(taskId);

    expect(run).toMatchObject({ ok: false });
    expect(ran).toEqual([]);
  });

  it("sends once when due and sets the next time", async () => {
    const { service, ran, goTo, task } = await setup();

    await service.look();
    expect(ran).toEqual([]);
    goTo(at(23, 9));
    await service.look();
    await service.look();

    expect(ran).toEqual(["Summarise"]);
    expect((await task()).nextRunAt).toBe(at(24, 9).toISOString());
  });

  it("skips what was missed while the app was closed", async () => {
    const { service, ran, goTo, task } = await setup();
    goTo(at(26, 12));

    await service.start();
    await service.look();
    await service.stop();

    expect(ran).toEqual([]);
    expect((await task()).nextRunAt).toBe(at(27, 9).toISOString());
  });

  it("does not start a task whose last chat is still waiting", async () => {
    const { service, ran, busy, goTo, chatId } = await setup();
    goTo(at(23, 9));
    await service.look();
    busy.add(chatId);
    goTo(at(24, 9));

    await service.look();

    expect(ran).toHaveLength(1);
  });

  it("keeps why a run could not start", async () => {
    const { service, fail, task } = await setup();
    fail();

    const run = await service.run((await task()).taskId);

    expect(run.ok).toBe(false);
    expect((await task()).lastError).toBe("FOLDER_NOT_TRUSTED");
  });

  it("does not run or bring back a task deleted during the same look", async () => {
    const { service, store, during, ran, goTo } = await setup();
    await service.save({ ...draft, name: "Second", prompt: "second" });
    goTo(at(23, 9));
    during.run = async () => {
      const all = await store.list();
      for (const task of all.ok ? all.value : []) {
        await service.delete(task.taskId);
      }
    };

    await service.look();

    expect(ran).toEqual(["Summarise"]);
    expect(await store.list()).toEqual({ ok: true, value: [] });
  });

  it("on stop, waits for a run that is starting and starts no other (S22)", async () => {
    const { service, during, ran, goTo } = await setup();
    await service.save({ ...draft, name: "Second", prompt: "second" });
    goTo(at(23, 9));
    let release: () => void = () => undefined;
    // Awaited, not polled: flushed writes come first, and a busy disk is slow.
    const started = new Promise<void>((begun) => {
      during.run = () =>
        new Promise<void>((resolve) => {
          release = resolve;
          begun();
        });
    });
    const looking = service.look();
    await started;

    let isStopped = false;
    const stopping = service.stop().then(() => {
      isStopped = true;
    });
    await Promise.resolve();
    expect(isStopped).toBe(false);
    release();
    await Promise.all([stopping, looking]);

    expect(ran).toEqual(["Summarise"]);
  });
});
