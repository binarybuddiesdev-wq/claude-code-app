/**
 * `electron-updater` behind the `Updates` port (F37). Nothing here runs by itself: each step
 * is one click, and only after the step before it (S47).
 */
import type { OutgoingHttpHeaders } from "node:http";
import { err, ok, type Result } from "../../shared/errors";
import type { Logger, Updates } from "../ports";

type ProgressListener = (progress: { readonly percent: number }) => void;

/** The part of `electron-updater`'s `autoUpdater` this module uses. */
export interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  allowPrerelease: boolean;
  logger: unknown;
  requestHeaders: OutgoingHttpHeaders | null;
  checkForUpdates: () => Promise<{
    readonly isUpdateAvailable: boolean;
    readonly updateInfo: { readonly version: string };
  } | null>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: (isSilent: boolean, isForceRunAfter: boolean) => void;
  on: (event: "download-progress", listener: ProgressListener) => unknown;
  removeListener: (
    event: "download-progress",
    listener: ProgressListener,
  ) => unknown;
}

/**
 * The library would send GitHub a lasting random id of this install with every check, for
 * staged roll-outs, which this app does not do (S36).
 */
const NO_ID = { "x-user-staging-id": "00000000-0000-0000-0000-000000000000" };

export function createUpdates(deps: {
  /** Called at the first check, so nothing of it exists before. */
  readonly open: () => Updater;
  readonly isPackaged: boolean;
  readonly version: string;
  readonly logger: Logger;
  /** Ends every claude.exe: the installer closes the app without waiting (S22). */
  readonly beforeInstall: () => Promise<void>;
  /** In case the installer could not be started, the app must not stay half closed. */
  readonly quit: () => void;
}): Updates {
  let updater: Updater | undefined;
  /** What the last check found, and what has been downloaded. */
  let found: string | null = null;
  let downloaded: string | null = null;
  let downloading: Promise<Result<void>> | undefined;
  let isInstalling = false;

  const failed = (event: string) => {
    deps.logger.warn(event, {});
    return err("UPDATE_FAILED", "The update could not be fetched");
  };
  const prepared = () => {
    const opened = deps.open();
    opened.autoDownload = false;
    opened.autoInstallOnAppQuit = false;
    opened.allowDowngrade = false;
    opened.allowPrerelease = deps.version.startsWith("0.");
    opened.requestHeaders = NO_ID;
    // Its messages hold addresses and paths (S39).
    opened.logger = null;
    return opened;
  };
  const fetch = async (
    from: Updater,
    version: string,
    onProgress: (percent: number) => void,
  ): Promise<Result<void>> => {
    const report: ProgressListener = ({ percent }) => {
      onProgress(Math.round(percent));
    };
    from.on("download-progress", report);
    try {
      await from.downloadUpdate();
      downloaded = version;
      return ok(undefined);
    } catch {
      return failed("updates.download_failed");
    } finally {
      from.removeListener("download-progress", report);
    }
  };

  return {
    async check() {
      if (!deps.isPackaged) {
        return err("UPDATE_FAILED", "Only the installed app can be updated");
      }
      try {
        updater ??= prepared();
        const answer = await updater.checkForUpdates();
        found =
          answer?.isUpdateAvailable === true ? answer.updateInfo.version : null;
        return ok(found);
      } catch {
        found = null;
        return failed("updates.check_failed");
      }
    },

    download(onProgress) {
      if (found === null || updater === undefined) {
        return Promise.resolve(
          err("UPDATE_FAILED", "There is nothing to download"),
        );
      }
      if (downloaded === found) return Promise.resolve(ok(undefined));
      downloading ??= fetch(updater, found, onProgress).finally(() => {
        downloading = undefined;
      });
      return downloading;
    },

    install() {
      const from = updater;
      if (from === undefined || found === null || downloaded !== found) return;
      if (isInstalling) return;
      isInstalling = true;
      void deps.beforeInstall().finally(() => {
        // Silent, and started again afterwards.
        from.quitAndInstall(true, true);
        deps.quit();
      });
    },
  };
}
