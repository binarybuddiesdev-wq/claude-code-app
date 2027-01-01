# 03 · How the app talks to `claude.exe`

## 1. Status of this protocol

Everything marked **Tested** was run against Claude Code **2.1.347** on this PC on
2026-12-15 with the scripts in `spikes/`. Everything marked **Documented** is in
Anthropic's public docs. The line-by-line control messages (`control_request`,
`control_response`) are **tested but not publicly documented**: they are what Anthropic's
Agent SDK uses internally, and they can change when Claude Code updates itself.

Rules that follow from this:

- All protocol knowledge lives in `src/main/claude/`.
- Parse defensively. A message with an unknown `type` or `subtype` is logged at debug
  level (type only, no content) and ignored. Extra fields are ignored. A missing optional
  field never throws.
- `tests/contract/` runs the real CLI and checks every shape below. Run it after each
  Claude Code update; it is the early warning.

Re-tested on **2.1.355** on 2026-12-22 with `tests/contract/`: every Tested shape below
still holds. Differences found then are marked **2.1.355**.

## 2. Starting the process

Executable: the absolute path found by `locate.ts` (on this PC,
`%USERPROFILE%\.local\bin\claude.exe`). Spawn with an argument array, `shell: false`,
`windowsHide: true`, `cwd` set to the chat's folder.

First message of a chat:

```
claude.exe -p
  --input-format stream-json
  --output-format stream-json
  --verbose
  --include-partial-messages
  --permission-prompt-tool stdio
  --permission-mode <auto|manual|acceptEdits|plan>
  --session-id <sessionId uuid>
  [--model <alias>]
  [--add-dir <chat attachments folder>]
```

Any later start of the same chat: the same, with `--resume <sessionId>` in place of
`--session-id <sessionId>`.

Notes:

- **Tested:** `--permission-prompt-tool stdio` makes the CLI send approval requests on
  stdout and wait for the answer on stdin.
- **Tested:** after `--resume` the permission mode is back to the default, so always
  pass `--permission-mode`.
- `--help` names the ask-every-time mode `manual`; the `init` message reports it as
  `default`. Treat the two as the same mode.
- **Documented:** `-p` skips the workspace trust dialog. The app's own trust prompt
  (spec F1) replaces it.
- **Documented:** sessions started with `-p` are left out of the terminal's resume
  picker and `--continue`, but can be resumed by ID.
- `cwd` must be absolute. **2.1.355:** an empty one silently becomes the app's own folder,
  so `args.ts` refuses it.
- **2.1.355:** below an 8.3 short path (`NAME~1`) every write asks for approval, even in
  `acceptEdits`, and carries no suggestions.
- Never pass: `--dangerously-skip-permissions`, `--allow-dangerously-skip-permissions`,
  `--permission-mode bypassPermissions`, `--permission-mode dontAsk`,
  `--bare`, `--system-prompt`, `--settings`, `--mcp-config`,
  `--plugin-dir`, `--plugin-url`.
- Environment: pass the parent environment through unchanged except remove
  `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ELECTRON_RUN_AS_NODE` and `NODE_OPTIONS`.
  Do not set `CLAUDE_CONFIG_DIR`.

## 3. Framing

One JSON object per line, UTF-8, `\n` terminated, in both directions. Read stdout with a
line splitter that handles a line arriving in several chunks. Lines can be large (an
image or a file's content); do not cap line length below 64 MB. Serialise writes to
stdin through a queue. stderr is plain text for diagnostics.

## 4. Messages the app sends

### User message (Tested)

```json
{"type":"user","message":{"role":"user","content":[
  {"type":"image","source":{"type":"base64","media_type":"image/png","data":"<base64>"}},
  {"type":"text","text":"What colour is this image?"}
]}}
```

`content` is an array of blocks. Images come before the text block. Supported image
types: `image/png`, `image/jpeg`, `image/gif`, `image/webp`. Size limits are not
documented; the spec's 5 MB limit is the app's own.

Claude Code reads `@path` and `@"path with spaces"` in the text itself: the file is in the
reply's context with no tool call and no approval card (Tested 2.1.358, relative to the
working folder). So the app suggests only names that stay inside the chat's folder (F45).

### File checkpoints and rewind (Tested 2.1.358)

With `CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING=true` in the environment and a `uuid` of the
app's choosing on the user message, Claude Code keeps the files its write and edit tools
change (under its own configuration folder). Changes made by commands are not kept. The app
sets it for saved chats only.

```json
{"type":"control_request","request_id":"rewind-1","request":{"subtype":"rewind_files",
  "user_message_id":"<uuid of the message>","dry_run":true}}
```

The answer is `{"canRewind":true,"filesChanged":["<full path>"],"insertions":1,
"deletions":1}`; without `dry_run`, `{"canRewind":true,"skippedLinks":0}`. An unknown id is
an `error` answer. It works on a process that resumed the session, with no other request
first. It restores a file that existed (also one removed since), **deletes** one the turns
created, and overwrites later changes made by hand without saying so; it undoes every turn
from that message on. A new empty file is listed too. So the app checks and saves the current files itself (S51).

### Approval answer (Tested)

Allow:
```json
{"type":"control_response","response":{"subtype":"success","request_id":"<id from request>",
  "response":{"behavior":"allow","updatedInput":{ ...the request's input, unchanged... }}}}
```

Deny. The reason the user gave follows a sentence saying that the user wrote it; sent bare,
Claude took it for a fault of the tool and did not follow it (2.1.358, seen 2026-12-24):
```json
{"type":"control_response","response":{"subtype":"success","request_id":"<id from request>",
  "response":{"behavior":"deny","message":"The user denied this action."}}}
```

"Always allow in this chat" (**Tested, 2.1.355**): allow as above and add
`"updatedPermissions"` inside the inner `response`, taken from the request's
`permission_suggestions` with `destination` forced to `"session"`, so nothing is written
to a settings file. The app keeps only:

- `{"type":"setMode","mode":"acceptEdits"}`, suggested for `Edit`: the session stops
  asking for file edits in the folder, and the app shows "Accept edits" for that chat;
- `{"type":"addRules","behavior":"allow",...}` whose rules name the asking tool, such as a
  `WebFetch` domain (suggested for `localSettings`; sent as `session`).

`addDirectories` (suggested for Bash and PowerShell) and everything else is dropped. The
app never answers a request by itself.

### Interrupt (Tested)

```json
{"type":"control_request","request_id":"<new id>","request":{"subtype":"interrupt"}}
```

Reply: `control_response` with `subtype: "success"`, then a `user` message containing
`[Request interrupted by user]`, then `result` with `subtype: "error_during_execution"`.

**2.1.355:** with stdin left open the process stays alive and takes the next message.
The reply to the interrupt is `{"still_queued":[]}`, and the partial text arrives as a
normal `assistant` message.

**2.1.358:** an interrupt sent before the first `init` is acted on only when every start-up
script has ended (33 s in one test). The app therefore ends that process, which has not
worked on the message yet, and starts another under the same session id.

Any other `control_request` from the CLI, and a `can_use_tool` the app cannot read, is
answered so the CLI does not wait for ever:
`{"type":"control_response","response":{"subtype":"error","request_id":"...","error":"Unsupported request"}}`

### Change permission mode (Tested)

```json
{"type":"control_request","request_id":"<new id>","request":{"subtype":"set_permission_mode","mode":"acceptEdits"}}
```
Reply: `{"type":"control_response","response":{"subtype":"success","request_id":"...","response":{"mode":"acceptEdits"}}}`

**2.1.355:** `auto` works with `-p`, both at start and by this request; a file write and a
command ran with no approval request. `manual` is reported as `default` in `init`.

### Models and effort (Tested, 2.1.355)

`{"subtype":"initialize"}` answers with `models`: `value`, `resolvedModel`, `displayName`,
`supportedEffortLevels`. It also carries account details, which the app does not read.
`{"subtype":"get_settings"}` answers with `applied.model` and `applied.effort`.
`--effort <low|medium|high|xhigh|max>` sets the effort at start, and
`{"subtype":"apply_flag_settings","settings":{"effortLevel":"high"}}` changes it (`null`
for the default). The app sends no other setting.

### Change model (Tested)

```json
{"type":"control_request","request_id":"<new id>","request":{"subtype":"set_model","model":"haiku"}}
```
Reply: `... "response":{"model":"claude-haiku-5-5"}`. The next turn uses the new model.

## 5. Messages the app receives

Seen in testing. Ignore every field not listed.

| `type` / `subtype` | When | Fields used |
|---|---|---|
| `system` / `init` | Start of every turn (not only the first) | `session_id`, `model`, `permissionMode`, `cwd`, `claude_code_version`, `slash_commands` |
| `system` / `status` | State changes | `status` (e.g. `requesting`) |
| `system` / `hook_started`, `hook_response` | A start-up script (hook) of a plugin or the user began, or ended | `hook_event`; only `SessionStart` was seen without `--include-hook-events` |
| `system` / `api_retry` | A request to the API failed and will be sent again (**2.1.358**, seen with no connection: 10 tries over about 3 minutes) | `attempt`, `max_retries`; `error_status` is null without a connection |
| `system` / `thinking_tokens` | While thinking | `estimated_tokens` |
| `stream_event` | Partial output | `event` (see §6), `parent_tool_use_id` |
| `assistant` | A complete assistant message | `message.id`, `message.model`, `message.content[]` (blocks: `text`, `thinking`, `tool_use` with `id`, `name`, `input`), `parent_tool_use_id` |
| `user` | A tool result, or an interrupt marker | `message.content[]` (block `tool_result` with `tool_use_id`, `content`, `is_error`), `parent_tool_use_id`; after an Edit also `tool_use_result` with `oldString`, `originalFile` (the file before it), `replaceAll` and `structuredPatch` (tested, 2.1.358) |
| `control_request` / `can_use_tool` | Approval needed | see §7 |
| `control_response` | Reply to the app's control request | `response.request_id`, `response.subtype`, `response.response` |
| `rate_limit_event` | After requests | `rate_limit_info.status`, `rate_limit_info.unifiedWindows` each with `utilization` (0 to 1) and `resetsAt` (epoch seconds), under `five_hour` and `seven_day` (F39) |
| `result` | End of a turn | `subtype` (`success`, `error_during_execution`, others), `is_error`, `result`, `session_id`, `num_turns` |

- **Context use (F39, Tested 2.1.358):** `assistant` messages carry `message.usage`; input,
  both cache figures and output together are what the context holds. `result.modelUsage`
  is keyed by model name and gives `contextWindow`.
- **2.1.355:** each content block arrives as its own `assistant` message, all with the same
  `message.id`. A `system` / `ui_invalidate` message can appear; it is ignored.
- One user message can produce several `assistant` and `user` messages before `result`.
- `parent_tool_use_id` is non-null for messages produced inside a sub-agent. First
  release: show the sub-agent's Task step as one activity row and do not render its
  inner messages.
- **Tested, 2.1.358:** no message is worked on until every `SessionStart` script has ended,
  and `initialize` is answered only then too. With no plugins the first word came after 3.5 s,
  with 6 scripts after about 16 s, all of the difference being the scripts.
- After the last text, `message_delta` has `delta.stop_reason: "end_turn"`; `result`
  follows once the closing scripts (`Stop` hooks) have ended, 3 to 6 s later with plugins.
- A turn is over only when `result` arrives or the process exits.

**Every session runs the scripts again (Tested 2026-12-25, 2.1.358).** A process cannot
serve a new chat for free: `/clear` in a running one starts a new session id and runs all
the SessionStart scripts again. Their lines arrive before any message, all `hook_started`
together and each `hook_response` as it ends. `initialize` is answered 0.2 to 0.4 s after
the last one, so its answer says that a process is ready, with scripts or without (the pool,
02 §3).

## 6. Streaming events

`stream_event.event` follows the Anthropic Messages streaming format:
`message_start`, `content_block_start` (`content_block.type` is `text`, `thinking` or
`tool_use`), `content_block_delta` (`delta.type` is `text_delta` with `text`,
`thinking_delta` with `thinking`, or `input_json_delta` with `partial_json`),
`content_block_stop`, `message_delta`, `message_stop`.

Use `text_delta` to grow the visible reply. When the matching complete `assistant`
message arrives, replace the streamed text with its content; the `assistant` message is
the source of truth and is what gets stored.

## 7. Approval request (Tested)

```json
{"type":"control_request","request_id":"942e8007-9133-4034-a23d-20dab165e01a",
 "request":{"subtype":"can_use_tool","tool_name":"Write","display_name":"Write",
  "input":{"file_path":"C:\\...\\hello.txt","content":"hi"},
  "description":"hello.txt",
  "permission_suggestions":[{"type":"setMode","mode":"acceptEdits","destination":"session"}],
  "tool_use_id":"toolu_01PqKnXqbjF6xxkN9T2Zwro4"}}
```

- The CLI waits, with no time limit seen, until the answer arrives.
- `tool_use_id` links the request to the `tool_use` block already received.
- After Deny the CLI emits a `user` message whose `tool_result` has `is_error: true` and
  the deny text, and Claude continues the turn.
- Tested result: with Deny, no file was created. With Allow, the file was created.

Building the diff for the approval card:

| Tool | Input fields | Card shows |
|---|---|---|
| `Write` | `file_path`, `content` | Diff of the current file (empty if new) against `content` |
| `Edit` | `file_path`, `old_string`, `new_string`, `replace_all` | Diff of `old_string` against `new_string`, with the file path |
| `Bash`, `PowerShell` | `command`, `description` | The full command in a code block |
| anything else | any | Tool name and pretty-printed JSON input |

The main process reads the current file for the Write diff; the renderer never reads
files. Field names for other tools must be confirmed in Phase 3 by observing real
requests.

Observed 2.1.355 input fields: `Read` `file_path`; `Edit` `file_path`, `old_string`,
`new_string`, `replace_all`; `Write` `file_path`, `content`; `Bash` and `PowerShell`
`command`, `description`; `WebFetch` `url`, `prompt`. A working directory given as a
short (8.3) path makes every file look outside it, so the app must pass long paths.

**Plan mode (Tested, 2.1.355):** Claude asks with `ExitPlanMode` (`plan`,
`planFilePath`). After Allow the CLI reports `{"type":"system","subtype":"status",
"permissionMode":"default"}`. The app follows any such report (`default` is Manual).
Because the CLI otherwise restores the mode from before Plan, the Allow reply carries
`updatedPermissions: [{"type":"setMode","mode":"default","destination":"session"}]`.

**Questions (Tested, 2.1.358, 2026-12-26):** Claude asks with `can_use_tool` for
`AskUserQuestion`, in `manual`, `auto`, `acceptEdits` and `plan` alike; the request also has
`requires_user_interaction: true`, which the app does not read.

```json
{"questions":[{"question":"Which colour?","header":"Colour","multiSelect":false,
  "options":[{"label":"Red","description":"Choose red"},{"label":"Blue","description":"Choose blue"}]}]}
```

The answer is an ordinary allow whose `updatedInput` is that input with `answers` added,
from each question's text to the answer:
`"answers":{"Which colour?":"Blue","Which fruits?":"Apple, Fig"}`. Words of the user's own
are accepted in place of a label, and several choices are one comma-joined string. The tool
result then quotes each pair. Allowed without `answers`, the result is "The user did not
answer the questions."; denied, it is the deny text.

## 8. Errors and exits

| Signal | Meaning | App behaviour |
|---|---|---|
| Spawn fails (`ENOENT`) | `claude.exe` missing | Transport reports exit with code and signal `null`; notice `CLAUDE_NOT_FOUND` |
| `assistant` with `error: "authentication_failed"` | Not logged in | Notice `CLAUDE_NOT_LOGGED_IN` (health message F12) |
| `result` with `startup_failure_reason: "resume_target_not_found"`, or that stderr | Transcript cleaned up | Notice `SESSION_LOST`; Phase 4 opens the chat read-only (F9) |
| `result` with `is_error: true` | Turn failed | `turn_end` with outcome `error`; the text is `result`, else `errors[]` |
| Process exits mid-turn | Crash or kill | `turn_end` error; next send restarts with `--resume` |

Captured on **2.1.355**:

- **Unknown session id on `--resume`:** no `init`. stderr
  `No conversation found with session ID: <id>`, then a `result` with
  `subtype: "error_during_execution"`, the same text in `errors[]` and
  `startup_failure_reason: "resume_target_not_found"`; exit code 1.
- **No login** (tried with an empty `CLAUDE_CONFIG_DIR`): `init` **is** sent, then an
  `assistant` message with `error: "authentication_failed"`, `api_error: "no_credential"`
  and text `Not logged in · Please run /login`, then `result` with `subtype: "success"`
  and `is_error: true`; exit code 1 once stdin closes. Nothing on stderr.

## 9. Fallback if the control messages stop working

In order of preference:

1. Pin the last working Claude Code version (`claude install <version>`) and tell the
   owner.
2. Switch `src/main/claude/` to Anthropic's Agent SDK for TypeScript, pointing
   `pathToClaudeCodeExecutable` at the installed `claude.exe`. Its `canUseTool`,
   `interrupt`, `setPermissionMode` and `setModel` map one-to-one to §4. Re-read the
   terms note in `README.md` before doing this.

Because only `src/main/claude/` knows the protocol, either change stays inside it.

## Project instructions (F19)

- **Tested (2026-12-23):** `appendSystemPrompt` in the `initialize` control request, written
  before the first user message, is added to Claude Code's instructions. Every process of
  every chat gets `initialize` with it at start: a fixed note about making files (F41, with
  the path of the app's Python when it has one, S50),
  then the user's and the project's instructions. No command-line argument is used.

## What is installed (F20)

- **Tested (2026-12-23):** `claude.exe plugin list --json` gives an array with `id`
  (`name@marketplace`), `version` and `enabled`. The `initialize` reply holds `commands`
  (`name`, `description`): skills and commands together. The control request `mcp_status`
  gives `mcpServers` (`name`, `status`; `pending` while still connecting). Its other fields
  can hold connection settings and are not read.
- **Tested (2026-12-27, CLI 2.1.358):** the control request `mcp_toggle` (`serverName`,
  `enabled`) turns a connector off or on and answers success with nothing in it, or an
  error for an unknown name. It works while the connector is still `pending`. The choice is
  kept for the process's Git repository (or folder, outside one), so new processes there
  start with it; one already running
  does not notice another's change.

- **Tested (2026-12-23):** `plugin list --json --available` gives `{ installed, available }`
  in about 3 s; `available` leaves out installed ones. `installed[].scope` is `user`,
  `project`, `local`, `synced` or `managed`; only the first three can be changed.
- Changes are `plugin enable|disable|install|uninstall|update <id>` and
  `mcp login|remove <name>`. `-y` is never passed, so an install that needs a command
  confirmed fails and is done in a terminal.

- Adding (F20): `claude mcp add --transport http --scope user <name> <url>` and
  `claude plugin marketplace add <url>`.

- A command (F23) is sent as an ordinary user message. A built-in one is answered without
  streaming: one `assistant` message with model `<synthetic>`, then `result`.

- `get_usage` (a control request, F25) answers with `subscription_type` and
  `rate_limits.limits[]` (`group` session or weekly, `percent`, `resets_at`, `scope`). No
  model is called. Other fields are not read.
- The usage question uses its own short process with `--setting-sources ""` and
  `--strict-mcp-config`, without `initialize`: the user's hooks would take up to a minute.

## Anthropic's skills (F40, Tested 2.1.358)

All are plain commands, run with a throwaway `CLAUDE_CONFIG_DIR` to observe them.

| Command | What it answers |
|---|---|
| `plugin marketplace list --json` | Array of `name`, `source` (`github`), `repo`, `installLocation` |
| `plugin marketplace add anthropics/skills --scope user` | Clones with Git over HTTPS; name `anthropic-agent-skills` |
| `plugin marketplace update anthropic-agent-skills` | Fetches the list; installed plugins stay as they are |
| `plugin install <name>@anthropic-agent-skills --scope user` | Installs one group |
| `plugin update <id> --scope user --json` | Last line: `outcome`, `updateOutcome` (`up_to_date` when unchanged) |

The groups are in `<installLocation>/.claude-plugin/marketplace.json`, `plugins[]`: `name`,
`description`, `source` (`./`), `strict` (false), `skills[]`. Versions are commit hashes. A
skill cannot be installed alone. A running session does not see a change.

## `claude auth status`

Prints JSON. Read: `loggedIn`, `email`, `orgName`, `orgId`, `subscriptionType`. The other
fields, which include folders on this PC, are dropped. No token is printed.

## Incognito chats

`--no-session-persistence` ("Don't save sessions to disk; they can't be resumed (only
works with --print)", `claude --help`, 2.1.355) is added for an incognito chat (F31).

## Terminal sessions (F34)

### Starting from one

The first start of an imported chat has, in place of `--session-id <sessionId>`:

```
  --resume <terminal session id> --fork-session --session-id <sessionId>
```

Later starts are the usual `--resume <sessionId>`.

- **Tested (2026-12-24, 2.1.358, stream-json input, from a session made in a terminal and
  from one made with `-p`):** the reply knows the earlier conversation, carries the new
  session id, and a new file with that name appears. A later `--resume <sessionId>` alone
  knows it too. The original file stays the same to the byte.
- **Tested (same run):** the copy's lines all have `entrypoint` `sdk-cli`, so a copy is never
  taken for a terminal session.
- **Tested (same run):** a start that ends before the first message leaves no file, and the
  same id can be used again. An id that has a file is refused: "Session ID … is already in
  use", exit code 1.
- **Tested (same run):** `--resume <id>` finds a session that was started in another folder.
  Without `--fork-session` it writes to the original file.
- **Documented:** two processes that resume one session both write to its file, and messages
  can be missing later; Anthropic's advice is `--fork-session`
  (`code.claude.com/docs/en/sessions`).

### The files

`%USERPROFILE%\.claude\projects\<folder>\<session id>.jsonl`, or the same below
`CLAUDE_CONFIG_DIR` when the user has set it. One JSON object per line.

**Documented:** the format is internal and may change with any version, and files are deleted
after `cleanupPeriodDays` (30 by default). A change can therefore stop imports, but not harm
chats already imported, which are the app's own copy. The supported way to read sessions is
the Agent SDK (`listSessions`, `getSessionMessages`). It is not used, for the reason in
`02-ARCHITECTURE.md` §1; it is the fallback if this reader cannot be kept working.

**Seen** in 81 terminal sessions written by 2.1.331 to 2.1.358 (2026-12-24; structure only):

| Fact | Used for |
|---|---|
| `entrypoint` is `cli` for a terminal and `sdk-cli` for `-p`, which is how this app starts it | Listing only terminal sessions |
| `cwd` changes during a session. The first one is the folder it was started in, within the first 8 lines | The folder |
| `{"type":"ai-title","aiTitle"}` is repeated through the file; in the last 256 KB wherever there was one (72 of 81) | The title |
| A `user` line typed by a person has `origin.kind: "human"`. Others are tool results, reminders, notices from tasks or other sessions, or summaries (`isMeta`, `isCompactSummary`) | What counts as typed |
| `assistant` lines hold `text`, `thinking` (often empty) or `tool_use` blocks; tool results are `tool_result` blocks in `user` lines | The events |
| `parentUuid` links each line to the one before | Rewound prompts |
| At a `compact_boundary` that link is null, and `logicalParentUuid` often names a line that is not in the file | See below |
| Many other line types, some holding copies of messages (`api-request-blob`); lines up to 2 MB; a few cut lines | Ignored |

**Order.** Take the lines as they stand in the file. When two typed prompts have the same
parent, the earlier one was rewound: leave it out with everything below it. Do not walk back
from the last line instead: the link breaks at a compacted conversation, and in 24 of the 81
sessions that would have dropped messages the user typed before it. The rule above left out
6 of 1,627, all of them rewound.

**Conversion.**

| Line | Becomes |
|---|---|
| `user`, `origin.kind` is `human` | `user_message` with its time. A command (`<command-message>`) is shown as it was typed, such as `/name text`; an image is an attachment without a thumbnail |
| `user` text starting `[Request interrupted` | `turn_end`, `stopped` |
| `user` with `tool_result` | `tool_result`; `denied` is false, a refusal shows as failed |
| `assistant` `text`, `thinking`, `tool_use` | `assistant_text` with its time, `thinking` unless empty, `tool_call` |
| Anything else | Nothing |

A `turn_end`, `done`, goes before each typed message that follows a reply, and at the end,
unless that turn has already ended as `stopped`. A tool call without a result is closed as
for any chat that was cut off.

## Turning memory off

Tested with 2.1.358, 2026-12-25. With `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` in the process
environment the `system`/`init` message has no `memory_paths` and the request is about 900
tokens smaller; without it `memory_paths.auto` names the memory folder. The app sets it for
a chat when "Memory" is unticked, and always for an incognito chat, and never sets it to anything else, so a user's own value
is left alone.
