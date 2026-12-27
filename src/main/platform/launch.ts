import { spawn } from "node:child_process";
import type { Launch } from "./editor";

/** Detached, with no shell: the editor outlives the app and reads no command line. */
export const launchDetached: Launch = (executable, args, env) =>
  new Promise((resolve) => {
    const child = spawn(executable, [...args], {
      env,
      shell: false,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", () => {
      resolve(false);
    });
    child.once("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
