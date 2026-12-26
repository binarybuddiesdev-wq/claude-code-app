import { describe, expect, it, vi } from "vitest";
import {
  createUpdates,
  type Updater,
} from "../../../../src/main/platform/updater";
import { FakeLogger } from "../../../fakes/fake-logger";

function setup({ isPackaged = true, version = "1.0.0" } = {}) {
  let onProgress: ((progress: { percent: number }) => void) | undefined;
  const updater: Updater = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    allowDowngrade: true,
    allowPrerelease: false,
    logger: console,
    requestHeaders: null,
    checkForUpdates: vi.fn(() =>
      Promise.resolve({
        isUpdateAvailable: true,
        updateInfo: { version: "1.1.0" },
      }),
    ),
    downloadUpdate: vi.fn(() => {
      onProgress?.({ percent: 41.6 });
      return Promise.resolve([]);
    }),
    quitAndInstall: vi.fn(),
    on: (_event, listener) => {
      onProgress = listener;
    },
    removeListener: () => undefined,
  };
  const open = vi.fn(() => updater);
  const logger = new FakeLogger();
  const order: string[] = [];
  updater.quitAndInstall = vi.fn(() => order.push("install"));
  const updates = createUpdates({
    open,
    isPackaged,
    version,
    logger,
    beforeInstall: async () => {
      await Promise.resolve();
      order.push("closed");
    },
    quit: () => order.push("quit"),
  });
  /** `install` answers at once and goes on by itself. */
  const installed = async () => {
    updates.install();
    await new Promise((done) => setImmediate(done));
  };
  return { updater, open, updates, order, installed };
}

describe("updates the user chooses (F37, S47)", () => {
  it("touches the updater only on a click, with nothing automatic", async () => {
    const { updater, open, updates } = setup();
    expect(open).not.toHaveBeenCalled();

    expect(await updates.check()).toEqual({ ok: true, value: "1.1.0" });

    expect(updater).toMatchObject({
      autoDownload: false,
      autoInstallOnAppQuit: false,
      allowDowngrade: false,
      allowPrerelease: false,
      logger: null,
    });
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it("sees pre-releases only from a version that starts with 0", async () => {
    const { updater, updates } = setup({ version: "0.9.0" });

    await updates.check();

    expect(updater.allowPrerelease).toBe(true);
  });

  it("refuses to download before a check, and to install before a download", async () => {
    const { updater, updates } = setup();

    expect((await updates.download(() => undefined)).ok).toBe(false);
    updates.install();
    await updates.check();
    updates.install();

    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it("downloads with progress, then installs on the click", async () => {
    const { updater, updates, installed, order } = setup();
    const seen: number[] = [];
    await updates.check();

    await updates.download((percent) => seen.push(percent));
    await installed();
    await installed();

    expect(seen).toEqual([42]);
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
    // Once, and only after every claude.exe has gone (S22).
    expect(order).toEqual(["closed", "install", "quit"]);
  });

  it("sends GitHub no identifier of this install (S36)", async () => {
    const { updater, updates } = setup();

    await updates.check();

    expect(updater.requestHeaders).toEqual({
      "x-user-staging-id": "00000000-0000-0000-0000-000000000000",
    });
  });

  it("joins a download that is running", async () => {
    const { updater, updates } = setup();
    await updates.check();

    const both = await Promise.all([
      updates.download(() => undefined),
      updates.download(() => undefined),
    ]);

    expect(both.every((each) => each.ok)).toBe(true);
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });

  it("forgets what was found when a later check finds nothing or fails", async () => {
    const { updater, updates, installed } = setup();
    await updates.check();
    await updates.download(() => undefined);
    updater.checkForUpdates = () => Promise.reject(new Error("offline"));

    await updates.check();
    await installed();

    expect((await updates.download(() => undefined)).ok).toBe(false);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it("downloads again when a newer version has appeared since", async () => {
    const { updater, updates } = setup();
    await updates.check();
    await updates.download(() => undefined);
    updater.checkForUpdates = () =>
      Promise.resolve({
        isUpdateAvailable: true,
        updateInfo: { version: "1.2.0" },
      });

    await updates.check();
    await updates.download(() => undefined);

    expect(updater.downloadUpdate).toHaveBeenCalledTimes(2);
  });

  it("says there is nothing newer", async () => {
    const { updater, updates } = setup();
    updater.checkForUpdates = () =>
      Promise.resolve({
        isUpdateAvailable: false,
        updateInfo: { version: "1.0.0" },
      });

    expect(await updates.check()).toEqual({ ok: true, value: null });
    expect((await updates.download(() => undefined)).ok).toBe(false);
  });

  it("reports a failure, and an app that was not installed", async () => {
    const { updater, updates } = setup();
    updater.checkForUpdates = () => Promise.reject(new Error("offline"));
    expect(await updates.check()).toMatchObject({
      error: { code: "UPDATE_FAILED" },
    });

    const built = setup({ isPackaged: false });
    expect(await built.updates.check()).toMatchObject({ ok: false });
    expect(built.open).not.toHaveBeenCalled();
  });
});
