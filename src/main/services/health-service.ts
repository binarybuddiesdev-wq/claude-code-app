import { ok, type Result } from "../../shared/errors";
import type { Health } from "../../shared/ipc";
import type { ClaudeLocator } from "../ports";

/** The oldest version the app has been tested with (spec §5). */
const TESTED_VERSION = "2.1.347";

export class HealthService {
  constructor(private readonly locator: ClaudeLocator) {}

  async check(): Promise<Result<Health>> {
    const found = await this.locator.locate();
    if (!found.ok) return found;
    const { path, version } = found.value;
    // `numeric` compares 2.1.99 and 2.1.347 as numbers.
    const isOutdated =
      version.localeCompare(TESTED_VERSION, "en", { numeric: true }) < 0;
    return ok({ path, version, isOutdated });
  }
}
