---
id: C1
title: Windows, Linux and older Nodes
release: 0.3
size: M
needs: B4, B6, D1, C2
owns: .github/workflows/test.yml, .gitattributes, src/config.js, src/git.js, src/import.js, src/watch.js, src/boards/backlog.js, src/boards/file.js, src/commands/add.js, src/commands/shipped.js, tools/look.js, test/help.js, test/platform.test.js
state: done
---
# C1 · Windows, Linux and older Nodes

It has only run on one Mac with Node 26.

## Build

- Run all tests with Node 22.15 and 24, fetched into scratch and not installed. Run them on Linux if a container tool is already here.
- Read every path, process and file-watching call for what differs on Windows. Test with `path.win32` where a real one isn't possible.
- The test workflow covers three systems and both Nodes, with actions pinned to exact commits and no more rights than reading.

## Done when

- All tests pass on Node 22.15, 24 and the newest
- What was not tried on a real Windows or Linux is in `docs/open.md`, and the README makes no claim beyond it
- The workflow file is valid

## Notes

AgentTales now retries brief Windows file locks. If a saved index is still unreadable, saving stops and leaves earlier work intact. If Windows blocks a rename, AgentTales tries up to ten times and removes its temporary copy on failure. An unreadable settings or answers file gives a short message on startup. A project request with an unreadable index returns HTTP 500 and the terminal names the file.

Folder matching uses the name on disk and keeps the original project key. Windows imports compare file number and creation time because Node 22 can report different device numbers for the same file. The path and process audit also changed Windows program lookup and removed Unix fallback directories there. Board checks use polling. On Windows a successful read now expires after 30 seconds even if a writer has kept the file open and its timestamp hasn’t changed. JSON and Markdown readers accept a leading byte order mark.

Tested the code at `afa6880` with scratch Node downloads, made-up projects and muted headless browsers. All six standard runs covered 304 tests each with no failures.

| Node | macOS passed / skipped | Debian 13 arm64 container passed / skipped |
|---|---|---|
| 22.15.0 | 287 / 17 | 285 / 19 |
| 24.24.0 | 287 / 17 | 285 / 19 |
| 26.15.1 | 287 / 17 | 285 / 19 |

The opt-in menu bar, launchd and real Backlog.md trials stayed off. Linux also skipped plutil and the case-insensitive disk test. The container allowed Chromium to create its sandbox namespaces. The demo looked intact in both appearances at 375 and 1280 pixels.

A CRLF checkout went from 26 plan problems and a broken guide example to both checks passing. Closing SQLite before cleanup resolved the simulated Windows deletion failures. On Linux with Node 24.24.0, a control that checked open handles only for directories and SQLite files passed 285 tests and skipped 19. A page reloading during a browser check exposed a timing issue. The helper now waits through a changed browser context. The three Windows path tests guard existing behavior. Deliberately wrong results made each fail.

The broader Windows file-lock simulation had one failure (284 passed, 19 skipped). Scanning all processes before every file removal widened a race during stale lock recovery. Eight simultaneous writers kept 74 of 80 saves, and 79 in an earlier trial. I reproduced the overlapping writers on 968d325 and this branch by replacing the old lock just before removal. This separate issue in `src/shipped.js` and a collision between non-Latin folder names are in [later.md](../docs/later.md).

Actionlint 1.7.12 accepted the workflow and rejected a copy with `content: read`. Both actions use commit IDs. CI checks 22.15.0 and 24 on three systems, plus 26 on Linux, with read-only contents. No push or GitHub run. No people tried it. [Open questions](../docs/open.md) cover real Windows and a Linux desktop. The README names neither system.

C5 and S3 can report the Mac and Linux container results and leave Windows unconfirmed. S3 owns the site’s platforms section. C2 can explain Windows port reservations that return EACCES. C3 should check executable lookup on Windows.

### Verification, 30 December 2026

Checked `75873cd` from a clean clone. The Node downloads match nodejs.org's checksums, and 26.15.1 is its newest stable release.

- `tools/check.sh` passed on the Mac with all three Nodes, 287 passed and 17 skipped each. The Debian container gave 285 and 19 each. Nothing failed.
- Actionlint 1.7.12 accepts the workflow and rejects `content: read`. GitHub gives the same commits for both action versions. No GitHub run.
- Seven of the changed files, put back to their old version one at a time, each failed their own test. A CRLF clone had no CRLF files, and its plan and guide checks passed.
- On Node 22.15.0, both as a Mac and with the platform name set to Windows, one folder added under several spellings stayed one project. Forty saves at once kept all 40. Thirty saves stopped at random left a valid index. A damaged or unreadable index was left as it was and gave a message without a stack. An index holding `[]` counts as empty, and one holding `null` stops the save with an unclear message.
- A 10,000-card board answered in about 40 ms. With an unreadable index the project page gave 500, the home page still opened and the project came back afterwards.
- With size and timestamp unchanged, a Windows-like server showed the change after 30 seconds and the Mac did not within 45. Allow a few seconds over 30 when timing the real one.
- A save killed just before its rename left the old index intact and a small `.new` file that nothing removes. The next save was refused for a few seconds, then worked.
- The demo looked right in Chromium in the container on Node 22.15.0, in both appearances at 375 and 1280 pixels.

Real Windows, a Linux desktop and GitHub remain untried. `docs/open.md` says so for the first two and names the Windows jobs. When merging, `docs/open.md` and `docs/later.md` conflict with `main` at their last lines. Keep both sides.

C2 landed first and shares the board readers, watcher and add command. C1 now depends on C2. The rebase kept C2’s native folder comparison and restore behavior, and clears the board error code after a successful Windows refresh.

### Verification after the rebase onto C2, 30 December 2026

Checked `ef980c6` from a clean clone. It contains all of `main` at `c6524fa`, so the merge conflicts described above are gone.

- `tools/check.sh` passed on the Mac with 22.15.0, 24.24.0 and 26.15.1: 363 tests, 345 passed and 18 skipped each. In the Debian 13 container, `node --test` passed 342 and skipped 21 on each. Nothing failed. All six Node downloads match nodejs.org's checksums, and 26.15.1 is still its newest stable release.
- Actionlint 1.7.12 accepts the workflow and rejects `content: read`. GitHub's tags for checkout v7.0.1 and setup-node v7.2.0 point to the pinned commits. No GitHub run.
- `main`'s version of eight changed files, put back one at a time, each failed `platform.test.js`. A clone with `core.autocrlf` on had no CRLF files, and its plan and guide checks passed.
- On Node 22.15.0, as a Mac and with the platform name set to Windows: five spellings of a folder stayed one project, 40 saves at once kept all 40, and 24 saves with a kill timer (22 and 23 were killed) left a valid index with those 40 still in it. Killed saves can leave a lock and a `.new` file. Damaged and unreadable indexes were left untouched and gave no stack. `null` still gives an unclear message and `[]` still counts as empty.
- A project folder with Cyrillic letters, `$(...)` and `%PATH%` in its name, HTML in titles, and card ids `../../../evil`, `CON` and `__proto__` saved normally. Every copy stayed inside the scratch home and nothing in the names ran.
- With size and timestamp unchanged, the Windows-like server showed a change after 30.0 seconds and the Mac did not within 45. A 10,000-card board usually answered in 10 to 75 ms with the Mac under heavy load. An unreadable index gave 500 on the project page only, and the page recovered.
- The demo ran in the container on Node 22.15.0. Its home and project pages looked right in Chromium 156 at 1280 and 375 pixels, with light and dark each seen at both widths, no sideways scrolling and no console messages. Ctrl+C on the Mac demo left no folder behind.

Still untried: real Windows, a Linux desktop and GitHub.
