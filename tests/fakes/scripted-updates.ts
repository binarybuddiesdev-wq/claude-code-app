import type { Updates } from "../../src/main/ports";
import { ok } from "../../src/shared/errors";

/** Stands in for the releases in the end-to-end build: no request is made. */
export function scriptedUpdates(): Updates {
  return {
    check: () => Promise.resolve(ok("9.9.9")),
    download: (onProgress) => {
      onProgress(100);
      return Promise.resolve(ok(undefined));
    },
    install: () => undefined,
  };
}
