import { describe, expect, it } from "vitest";
import { appCommand } from "../../../src/renderer/stores/app-commands";

const models = [{ value: "opus", name: "Opus 9", effortLevels: [] }];

describe("commands the app carries out (F23)", () => {
  it.each([
    ["/clear", { kind: "new" }],
    ["/usage", { kind: "settings" }],
    ["/focus", { kind: "focus", isOn: undefined }],
    ["/focus off", { kind: "focus", isOn: false }],
    ["/mcp", { kind: "plugins" }],
    ["/model Opus 9", { kind: "model", model: "opus" }],
    ["/effort high", { kind: "effort", effort: "high" }],
    ["/effort auto", { kind: "effort", effort: "default" }],
    ["/rename Trip plan", { kind: "rename", title: "Trip plan" }],
  ])("takes %s", (text, expected) => {
    expect(appCommand(text, models)).toEqual(expected);
  });

  it.each([
    "/compact",
    "/context",
    "/model unknown",
    "/effort ultracode on",
    "/mcp reconnect docs",
    "/rename",
    "please /clear",
  ])("leaves %s to Claude Code", (text) => {
    expect(appCommand(text, models)).toBeUndefined();
  });
});
