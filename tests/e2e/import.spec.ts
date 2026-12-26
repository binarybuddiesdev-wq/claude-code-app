import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures";

const ID = "11111111-1111-4111-8111-111111111111";

/** Made by hand: a real session is never copied into the repository. */
const lines = [
  {
    type: "user",
    uuid: "u1",
    parentUuid: null,
    timestamp: "2026-12-01T10:00:00.000Z",
    cwd: "C:\\nowhere\\old-place",
    entrypoint: "cli",
    origin: { kind: "human" },
    message: { role: "user", content: "a question from the terminal" },
  },
  {
    type: "assistant",
    uuid: "u2",
    parentUuid: "u1",
    timestamp: "2026-12-01T10:00:05.000Z",
    message: { id: "m1", content: [{ type: "text", text: "the old answer" }] },
  },
].map((line) => JSON.stringify(line));

test("imports a terminal session and continues it (F34, S46)", async ({
  appPage: page,
  sandbox,
}) => {
  const folder = join(sandbox.claude, "projects", "C--nowhere");
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${ID}.jsonl`);
  writeFileSync(file, lines.join("\n"));

  await page
    .getByRole("button", { name: "Import Claude Code sessions" })
    .click();
  const panel = page.getByRole("dialog");
  await panel
    .getByRole("checkbox", { name: /a question from the terminal/ })
    .check();
  await panel.getByRole("button", { name: "Import 1" }).click();
  await expect(panel.getByText("Imported 1 session.")).toBeVisible();
  await panel.getByRole("button", { name: "Done" }).click();

  await page
    .getByRole("button", { name: "a question from the terminal", exact: true })
    .click();
  await expect(page.getByText("the old answer")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveCount(0);
  await page.getByRole("button", { name: "Choose folder to continue" }).click();
  const trust = page.getByRole("button", { name: "Trust this folder" });
  // The project may have been trusted by an earlier spec.
  const box = page.getByRole("textbox", { name: "Message" });
  await expect(trust.or(box)).toBeVisible();
  if (await trust.isVisible()) await trust.click();
  await box.fill("go on");
  await box.press("Enter");

  await expect(page.getByText("go on", { exact: true })).toBeVisible();
  // The terminal session is as it was.
  expect(readFileSync(file, "utf8")).toBe(lines.join("\n"));
  await page.getByRole("button", { name: "New", exact: true }).click();
});
