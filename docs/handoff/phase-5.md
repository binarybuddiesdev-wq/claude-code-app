# Phase 5 · Attachments

Started on 2026-12-23 at the owner's request, **before the reviewer accepted Phase 2,
3 or 4**. Commits are local; the owner pushes.

## Task list (checked against F7, protocol §4, S31 to S34)

1. `attachments/`: limits, magic-byte check, safe name, copy, thumbnail; sending with
   image blocks, copied files, `--add-dir` and the "Attached files:" list.
2. Attach button, drop overlay, paste; chips in the composer and the sent message.
3. Plan checks, gate, hand-off note.

## Hand-off (2026-12-23)

All tasks are built. Commit range: `3f96989..257dad3`. Nothing pushed.

Checks (`pnpm gate` exit 0: 604 tests in 31 files; end to end: 24 passed)

- A6: pass with the real CLI: a picked image and text file, and a pasted image.
- A 6 MB image, an 11th attachment and a text file renamed `.png`: refused (unit and
  component tests; not tried by hand).
- `..\..\x.txt` stays inside the attachment folder: unit test.

Changed from the documents, updated in the same commits

- `attachments.add(chatId, source)` became `pick`, `addFile` and `remove`: chosen
  files wait in main and are copied on send.
- Also refused: Claude's credentials file (by any link or second name) and images over
  40 megapixels.

Not done or not seen

- Dropping a file onto the real window: component test only.
- GIF and WebP thumbnails are stored at full size.
- Retry after "not logged in" resends the text without its attachments.
