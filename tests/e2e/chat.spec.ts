import JSZip from "jszip";
import { existsSync, writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { _electron as electron } from "@playwright/test";
import { docxFile, pdfFile, pptxFile, xlsxFile } from "../support/documents";
import { expect, test } from "./fixtures";

// One app for all tests here: each step builds on the one before.
test.describe.configure({ mode: "serial" });

test("a chat starts straight away, in the app's own folder (F1)", async ({
  appPage: page,
  sandbox,
}) => {
  await page.getByRole("textbox", { name: "Message" }).fill("sample");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(existsSync(join(sandbox.userData, "Claude Code App"))).toBe(true);
  await page.getByRole("button", { name: "New", exact: true }).click();
});

test("a folder is used only after it is trusted (F1, S29, S30)", async ({
  appPage: page,
  sandbox,
}) => {
  const addFolder = async () => {
    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByRole("menuitemradio", { name: "Add folder…" }).click();
  };
  await addFolder();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(sandbox.project);

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Choose folder" }),
  ).toBeVisible();

  await addFolder();
  await dialog.getByRole("button", { name: "Trust this folder" }).click();
  await expect(
    page.getByRole("button", { name: "project", exact: true }),
  ).toBeVisible();
});

test("a reply renders markdown, shows HTML as text and runs nothing (F2, S10, S11)", async ({
  appPage: page,
}) => {
  await page.getByRole("textbox", { name: "Message" }).fill("sample");
  await page.keyboard.press("Enter");
  const log = page.getByRole("log");

  await expect(log.getByRole("table")).toBeVisible();
  await expect(log.getByRole("listitem")).toHaveCount(2);
  await expect(log.locator(".hljs-keyword, pre span").first()).toBeVisible();
  await expect(log).toContainText("<script>window.injected = 1</script>");
  await expect(log.locator("img, script")).toHaveCount(0);
  expect(await page.evaluate(() => "injected" in window)).toBe(false);
  await expect(
    log.getByRole("link", { name: "https://example.com/pixel.png" }),
  ).toBeVisible();
  await expect(log.getByRole("link", { name: "file" })).toHaveCount(0);

  // Find in chat marks the words without changing them (F42).
  await page.keyboard.press("Control+f");
  await page.getByRole("searchbox", { name: "Find in chat" }).fill("injected");
  await expect(page.getByRole("search")).toContainText("1 of 2");
  // The box keeps its width: the bar has the chat's room to stand in.
  const found = await page
    .getByRole("searchbox", { name: "Find in chat" })
    .boundingBox();
  expect(found?.width).toBeGreaterThan(150);
  expect(
    await page.evaluate(() => CSS.highlights.get("found-current")?.size),
  ).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("search")).toHaveCount(0);
});

test("a web link opens outside the window (S12)", async ({
  appPage: page,
  electronApp: app,
}) => {
  await app.evaluate(({ shell }) => {
    shell.openExternal = (url) => {
      Reflect.set(globalThis, "openedUrl", url);
      return Promise.resolve();
    };
  });
  const before = page.url();

  await page.getByRole("link", { name: "site" }).click();

  await expect
    .poll(() =>
      app.evaluate(() => {
        const url: unknown = Reflect.get(globalThis, "openedUrl");
        return url;
      }),
    )
    .toBe("https://example.com/");
  expect(page.url()).toBe(before);
});

test("a chat is exported to the file the user picks (F43)", async ({
  appPage: page,
  electronApp: app,
  sandbox,
}) => {
  const target = `${sandbox.project}\\exported.md`;
  // The native save dialog cannot be driven; it answers with this file.
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () =>
      Promise.resolve({ canceled: false, filePath });
  }, target);

  await page.getByRole("button", { name: "Chat menu" }).click();
  // The last row is in sight, not scrolled away.
  await expect(
    page.getByRole("menuitem", { name: /^Delete/ }),
  ).toBeInViewport();
  await page.getByRole("menuitem", { name: "Export as Markdown" }).click();

  await expect
    .poll(() => (existsSync(target) ? readFileSync(target, "utf8") : ""))
    .toContain("## Claude");
  unlinkSync(target);
});

test("code and messages can be copied although S5 denies every permission", async ({
  appPage: page,
  electronApp: app,
}) => {
  const copy = page.getByRole("button", { name: "Copy code" });

  await copy.click();

  await expect(copy).toHaveText("Copied");
  const text = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(text.trim()).toBe("const answer = 42;");
});

test("Stop ends a long reply and the next message works (F6)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("slow");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toContainText("partial answer");

  await page.keyboard.press("Escape");

  await expect(page.getByRole("log")).toContainText("Stopped");
  await box.fill("sample");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table")).toBeVisible();
});

test("a message written ahead waits, and Stop gives it back (F35)", async ({
  appPage: page,
}) => {
  const box = page.getByRole("textbox", { name: "Message" });
  const waiting = page.getByRole("list", { name: "Sent after this reply" });
  await box.fill("slow");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await box.fill("sample");
  await page.keyboard.press("Enter");
  await expect(waiting).toContainText("sample");
  await expect(waiting).toBeInViewport();
  await expect(box).toHaveValue("");

  await page.getByRole("button", { name: "Stop" }).click();

  await expect(box).toHaveValue("sample");
  await expect(waiting).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table").last()).toBeInViewport();
});

test("the view stays at the newest text when the window shrinks (05 §6)", async ({
  appPage: page,
  electronApp: app,
}) => {
  const resize = (width: number, height: number) =>
    app.evaluate(
      (electron, size) => {
        electron.BrowserWindow.getAllWindows()[0]?.setContentSize(...size);
      },
      [width, height] as const,
    );

  await resize(720, 520);

  await expect(
    page.getByRole("button", { name: "Copy message" }).last(),
  ).toBeInViewport();
  await resize(1200, 800);
});

test("a permission request waits for the user and can be stopped (S23)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("textbox", { name: "Message" }).fill("approve");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Needs your input")).toBeVisible();

  await page.getByRole("button", { name: "Stop" }).click();

  await expect(page.getByRole("log")).toContainText("Stopped");
});

test("a request is answered only by a click on its card (F4, S26)", async ({
  appPage: page,
}) => {
  for (const [button, outcome] of [
    ["Allow once", "It was allowed."],
    ["Deny", "It was denied."],
  ] as const) {
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByRole("textbox", { name: "Message" }).fill("approve");
    await page.keyboard.press("Enter");
    const card = page.getByRole("group", { name: /^Allow Claude/ });
    await expect(card).toContainText("C:\\notes.txt");
    // A fresh card: neither key answers it.
    await page.keyboard.press("Enter");
    await page.keyboard.press(" ");
    await expect(card).toBeVisible();

    await page.getByRole("button", { name: button }).click();

    await expect(page.getByRole("log")).toContainText(outcome);
    await expect(card).toHaveCount(0);
  }
});

test("a missing Claude Code is explained on start (F12)", async ({
  sandbox,
}) => {
  const app = await electron.launch({
    args: [".", `--user-data-dir=${sandbox.userData}-none`],
    env: { ...process.env, USERPROFILE: sandbox.project, PATH: "", Path: "" },
  });
  const page = await app.firstWindow();

  await expect(
    page.getByRole("heading", { name: "Claude Code is not installed" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await app.close();
});

test("the model menu stays inside the window (05 §6)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: /^Default/ }).click();

  await expect(page.getByRole("menu")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
});

test("effort is chosen inside the model menu (F10)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: /^Default/ }).click();
  await page.getByRole("menuitem", { name: /^Effort/ }).click();
  await page.getByRole("menuitemradio", { name: "High", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Default High" }),
  ).toBeVisible();
});

test("a chat's options menu stays inside the window (05 §6)", async ({
  appPage: page,
}) => {
  const sidebar = page.getByRole("navigation", { name: "Chats" });
  await sidebar
    .getByRole("button", { name: /^Options for/ })
    .first()
    .click();

  const menu = await page.getByRole("menu").boundingBox();

  expect(menu?.x ?? -1).toBeGreaterThanOrEqual(0);
  await page.keyboard.press("Escape");
});

test("the chosen theme reaches the page (F11)", async ({ appPage: page }) => {
  // Playwright forces a light page unless told not to.
  await page.emulateMedia({ colorScheme: null });
  const isDark = () =>
    page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Appearance" }).click();
  const theme = (name: string) =>
    page.getByRole("group", { name: "Theme" }).getByRole("button", { name });

  for (const chosen of ["Dark", "Light"]) {
    await theme(chosen).click();
    await expect.poll(isDark).toBe(chosen === "Dark");
  }
  await theme("Match system").click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
});

test("a chosen text file opens as a preview inside the window (F7, S34)", async ({
  appPage: page,
  electronApp: app,
  sandbox,
}) => {
  const pickInstead = (path: string) =>
    app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, path);
  const file = join(sandbox.project, "long.txt");
  writeFileSync(file, "a line of the file\n".repeat(400));
  await pickInstead(file);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: "Add files or folder" }).click();
  await page.getByRole("menuitem", { name: /^Upload/ }).click();

  await page.getByRole("button", { name: "Open long.txt" }).click();
  const dialog = page.getByRole("dialog", { name: "long.txt" });
  await expect(dialog).toContainText("400 lines");
  // However long the text, the dialog stays in the window and scrolls inside.
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // Once sent, the chat's own copy opens the same way.
  await page.getByRole("textbox", { name: "Message" }).fill("sample");
  await page.keyboard.press("Enter");
  await page
    .getByRole("log")
    .getByRole("button", { name: "Open long.txt" })
    .click();
  await expect(dialog).toContainText("400 lines");
  await expect(dialog).toContainText("a line of the file");
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "New", exact: true }).click();
  await pickInstead(sandbox.project);
});

test("a PDF shows its first page and count, and PDF and Word files open as pages (F7, S47)", async ({
  appPage: page,
  electronApp: app,
  sandbox,
}) => {
  const paths = ["two.pdf", "note.docx", "book.xlsx"].map((name) =>
    join(sandbox.project, name),
  );
  writeFileSync(paths[0] ?? "", pdfFile(2));
  writeFileSync(paths[1] ?? "", await docxFile("Hello from Word"));
  writeFileSync(
    paths[2] ?? "",
    await xlsxFile({
      Prices: [
        ["Item", "Price"],
        ["Tea", { value: 3, format: 164 }],
      ],
    }),
  );
  const pickInstead = (filePaths: readonly string[]) =>
    app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [...chosen] });
    }, filePaths);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await pickInstead(paths);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: "Add files or folder" }).click();
  await page.getByRole("menuitem", { name: /^Upload/ }).click();
  const tiles = page.getByRole("list", { name: "Attachments" });
  await expect(tiles).toContainText("2 pages");

  await page.getByRole("button", { name: "Open two.pdf" }).click();
  const pdf = page.getByRole("dialog", { name: "two.pdf" });
  await expect(pdf).toContainText("PDF · 2 pages ·");
  await expect(pdf).toBeInViewport({ ratio: 1 });
  // Its words can be found and selected (F7).
  const find = pdf.getByRole("searchbox", { name: "Find in document" });
  await find.fill("NUMBER");
  await expect(pdf.getByRole("search")).toContainText("1 of 2");
  await find.press("Enter");
  await expect(pdf.getByRole("search")).toContainText("2 of 2");
  const marked = () =>
    page.evaluate(() => {
      const [range] = [...(CSS.highlights.get("found-current") ?? [])];
      return range instanceof Range ? range.toString() : "";
    });
  await expect.poll(marked).toBe("number");
  await pdf.getByText("Page number 2").selectText();
  expect(await page.evaluate(() => String(window.getSelection()))).toBe(
    "Page number 2",
  );
  await find.fill("");
  const first = pdf.getByRole("img", { name: "Page 1 of 2" });
  // Drawn, not only held open: some pixel of the white page is dark.
  await expect
    .poll(() =>
      first.evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas
          .getContext("2d")
          ?.getImageData(0, 0, canvas.width, canvas.height).data;
        return data?.some((value, at) => at % 4 === 0 && value < 100) ?? false;
      }),
    )
    .toBe(true);
  const fitted = (await first.boundingBox())?.width ?? 0;
  await pdf.getByRole("button", { name: /%/ }).click();
  await page.getByRole("menuitemradio", { name: "50%", exact: true }).click();
  await expect
    .poll(async () => (await first.boundingBox())?.width ?? fitted)
    .toBeLessThan(fitted);
  await page.keyboard.press("Escape");
  await expect(pdf).toHaveCount(0);

  await page.getByRole("button", { name: "Open note.docx" }).click();
  const docx = page.getByRole("dialog", { name: "note.docx" });
  await expect(
    docx.frameLocator("iframe").getByText("Hello from Word"),
  ).toBeVisible();
  await expect(docx).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(docx).toHaveCount(0);

  await page.getByRole("button", { name: "Open book.xlsx" }).click();
  const book = page.getByRole("dialog", { name: "book.xlsx" });
  await expect(book.getByRole("cell", { name: "£3.00" })).toBeVisible();
  await page.screenshot({ path: "test-results/excel-preview.png" });
  await page.keyboard.press("Escape");
  await expect(book).toHaveCount(0);
  // Nothing the content policy refused (S3).
  expect(problems).toEqual([]);

  await page.getByRole("button", { name: "Remove two.pdf" }).click();
  await page.getByRole("button", { name: "Remove note.docx" }).click();
  await page.getByRole("button", { name: "Remove book.xlsx" }).click();
  await pickInstead([sandbox.project]);
});

test("an Excel file made to run for ever is given up on, and the window lives (S47)", async ({
  appPage: page,
  electronApp: app,
  sandbox,
}) => {
  test.setTimeout(60_000);
  // One link over every cell of a sheet: the library would make each of them.
  const file = join(sandbox.project, "endless.xlsx");
  const zip = await JSZip.loadAsync(await xlsxFile({ a: [["x"]] }));
  const sheet = "xl/worksheets/sheet1.xml";
  const xml = (await zip.file(sheet)?.async("string")) ?? "";
  zip.file(
    sheet,
    xml.replace(
      "</sheetData>",
      '</sheetData><hyperlinks><hyperlink ref="A1:XFD1048576" location="a"/></hyperlinks>',
    ),
  );
  writeFileSync(file, await zip.generateAsync({ type: "uint8array" }));
  const pickInstead = (filePaths: readonly string[]) =>
    app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [...chosen] });
    }, filePaths);
  await pickInstead([file]);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: "Add files or folder" }).click();
  await page.getByRole("menuitem", { name: /^Upload/ }).click();

  await page.getByRole("button", { name: "Open endless.xlsx" }).click();
  const dialog = page.getByRole("dialog", { name: "endless.xlsx" });
  await expect(dialog.getByRole("alert")).toHaveText(
    "This file could not be shown.",
    { timeout: 30_000 },
  );
  await dialog.getByRole("button", { name: "Close preview" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Remove endless.xlsx" }).click();
  await pickInstead([sandbox.project]);
});

test("PowerPoint opens as slides, and + lists the plugin pages (F7, S47)", async ({
  appPage: page,
  electronApp: app,
  sandbox,
}) => {
  const file = join(sandbox.project, "deck.pptx");
  writeFileSync(file, await pptxFile(["Opening words", "Closing words"]));
  const pickInstead = (filePaths: readonly string[]) =>
    app.evaluate(({ dialog }, chosen) => {
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [...chosen] });
    }, filePaths);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await pickInstead([file]);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("button", { name: "Add files or folder" }).click();
  await page.getByRole("menuitem", { name: "Plugins" }).click();
  await expect(
    page.getByRole("menuitem", { name: /^Add or manage plugins/ }),
  ).toBeInViewport();
  await page.getByRole("menuitem", { name: /^Upload/ }).click();

  await page.getByRole("button", { name: "Open deck.pptx" }).click();
  const deck = page.getByRole("dialog", { name: "deck.pptx" });
  await expect(deck).toContainText("Page 1 / 2");
  await expect(deck.getByText("Opening words")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(deck).toHaveCount(0);
  expect(problems).toEqual([]);

  await page.getByRole("button", { name: "Remove deck.pptx" }).click();
  await pickInstead([sandbox.project]);
});

test("the + menu lights no row by itself when the pointer leaves it (05 §6)", async ({
  appPage: page,
}) => {
  await page.getByRole("button", { name: "Add files or folder" }).click();
  const upload = page.getByRole("menuitem", { name: /^Upload/ });
  const colour = () =>
    upload.evaluate((row) => getComputedStyle(row).backgroundColor);
  await page.getByRole("menuitemradio", { name: "Memory" }).hover();
  await page.mouse.move(5, 300);

  await expect.poll(colour).toBe("rgba(0, 0, 0, 0)");

  // The keyboard still shows where it is.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect.poll(colour).not.toBe("rgba(0, 0, 0, 0)");
  await page.keyboard.press("Escape");
});
