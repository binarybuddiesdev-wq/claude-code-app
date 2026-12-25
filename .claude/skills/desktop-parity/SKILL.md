---
name: desktop-parity
description: Use in Claude Code App when adding or fixing a screen, menu, setting or behaviour so it matches the Claude desktop app, or when asked what is still missing.
---

# Desktop parity

Goal: the same layout and behaviour as the Claude desktop app. Fonts, icons, names and
logos stay our own. Load `ui-quality` and `react-developer` as well.

## Order of work

1. Look at the reference. Captures live in `docs/reference/screenshots/`, which is
   git-ignored because they show private titles and account details. Never commit one,
   attach one to an issue or copy its personal text into code or tests. They are sorted into
   one folder per part of the app; its `README.md` lists them. Put a new capture in its
   folder.
2. No capture for it? Capture it by opening and looking only. Change no setting, send
   nothing.
   Keep the window maximised. Capture everything before building: each state and hover, each
   menu and submenu, what a click opens, and both ends of anything that scrolls. File the
   captures by area and add them to the folder's `README.md`.
3. Write down every control on the screen and what each one does.
4. Sort them: possible locally, needs a claude.ai service, or blocked by a security
   control. Put the first group in `docs/01-SPEC.md` before any code. Report the others
   by name; do not build a stand-in.
5. Build, with tests, then look at it in the running app next to the capture.

## Every control must work

A setting that changes nothing is a defect. For each one, a test shows the effect (what
is sent to the CLI, what is stored, what appears), not only that it can be clicked.

## Common misses

- Hover, selected and focus looking the same in a list.
- Native dropdowns where the desktop app has a styled menu.
- Missing Escape and click-outside to close.
- A page that waits for the CLI before showing anything: show what is cached, then
  refresh.
- 24-hour times where the desktop app shows 12-hour.
