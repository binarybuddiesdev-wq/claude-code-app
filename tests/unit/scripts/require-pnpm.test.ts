import { describe, expect, it } from "vitest";
import { isPnpmUserAgent } from "../../../scripts/require-pnpm.mjs";

describe("isPnpmUserAgent", () => {
  it("accepts an install started by pnpm", () => {
    expect(isPnpmUserAgent("pnpm/11.15.1 npm/? node/v24.13.1 win32 x64")).toBe(
      true,
    );
  });

  it.each([
    ["npm", "npm/11.6.0 node/v24.13.1 win32 x64 workspaces/false"],
    ["yarn", "yarn/4.9.0 npm/? node/v24.13.1 win32 x64"],
    ["bun", "bun/1.2.0 npm/? node/v24.13.1 win32 x64"],
    ["an agent that only mentions pnpm later", "npm/11.6.0 pnpm/11.15.1"],
    ["an empty agent", ""],
    ["a missing agent", undefined],
  ])("refuses %s", (_label, userAgent) => {
    expect(isPnpmUserAgent(userAgent)).toBe(false);
  });
});
