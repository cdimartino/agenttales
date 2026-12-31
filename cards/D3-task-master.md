---
id: D3
title: Task Master
release: 0.4
size: M
needs: D1
owns: src/boards/taskmaster.js, test/boards/taskmaster.test.js
state: done
---
# D3 · Task Master

The second biggest audience.

## Build

- Look up how Task Master stores tasks, subtasks and tags today. Show them in the usual shape, with tags or parents as groups.
- Answers only if it has a proper place for them, and never by starting its model.

## Done when

- A real Task Master project made in scratch shows correctly and live, without an API key
- It passes the shared tests
- The versions tried are in the notes

## Notes

`agenttales add` finds local Task Master projects. The reader follows both bare and tagged lists in `.taskmaster/tasks/tasks.json`. Each task and subtask counts as a card, grouped by parent and, when several tags have work, by tag. The master tag keeps ids like `1` and `2.1` even when another tag appears. Other tags use ids like `race:1`.

Blocked cards explain where to change status. Review can mean peer review or testing, so it stays in progress. Task Master has no dedicated place for replies, and adding words can start a model. The reader sends nothing. Task Master cannot tell us whether an agent is active, so the page counts in-progress work as stopped.

Two surprises came up. A fresh project has no task file, so the offline trial seeds an empty list after `init` and uses the CLI for all the work. Closing a task can leave pending subtasks behind. Only finished parts of done or cancelled tasks appear, and cancelled cards themselves stay out of the counts.

On macOS with Node 26.15.0, the opt-in trial ran twice each with Task Master **0.43.1** and **1.0.0-rc.1**, without keys and with networking blocked for the CLI. After `set-status` returned, the project list updated in 729 and 215 ms on 0.43.1, and 882 and 1,268 ms on the release candidate. To repeat, set `AGENTTALES_TRY_TASKMASTER` to the installed `dist/task-master.js` and run `node --test test/boards/taskmaster.test.js`. All ten shared tests passed. For 5,000 cards the best of three reads took 3.9 ms and the stamp took under 0.1 ms.

Checked a larger scratch project against the file and CLI list. The open page updated in 3.08 seconds without reloading. At 375 and 1280 pixels in light and dark, eight cards appeared across three groups. Saved words for `race:1` appeared on the right card and a finished card without a date stayed undated.

Nobody tried this with their own project. Ask a Task Master user to compare the groups and counts with `task-master list --with-subtasks` across two tags. Online storage, Windows and Linux were not tried. C5 should list Task Master in the README. The missing-board message in `agenttales add` still names only Backlog.md and agenttales.json as folder options.

### After review

Task Master can save `subtasks: null` for a task with no parts. The regression test reproduced the error that hid the whole project. The reader now treats null like an omitted list and still flags other non-lists. Parents with the same title in a tag get their task numbers in the group labels. If automatic storage has both an API endpoint and a token, the reader warns about online storage. It does not inspect sign-in sessions, so it cannot detect an online project selected only through a session.

Both offline trials passed again. The project list changed after 1,517 ms on 0.43.1 and 1,630 ms on 1.0.0-rc.1. Planning could not install 1.1.0-rc.0 because npm lacked `@tm/cli`. A scratch copy with a null list and two parents named Sail showed ten cards in four groups in light and dark at 375 and 1280 pixels. The open page updated 2.85 seconds after the CLI finished. Only made-up projects were checked. The question for Task Master users is in [open.md](../docs/open.md).

### Verification

Checked 9e41fd2 from a clean clone on 29 December 2026 (macOS, Node 26.15.0, load 53 to 78). `tools/check.sh` passed: 310 tests, 292 passed, 18 skipped. The real trial passed on 0.43.1 and 1.0.0-rc.1 without keys or network. The status showed after 1,494 and 1,427 ms.

- A new project, filled by the 0.43.1 command line, had two tags, two subtasks and a cancelled task. The page showed the same seven cards in three groups as `tasks.json` and, for `master`, `task-master list --with-subtasks`. An open page changed 6.0 seconds after the file was written, without reloading. No sideways scrolling at 375 or 1280 pixels, in dark and light. Light was forced on the page, not set on the Mac.
- Cut-off JSON and a missing folder kept the last good copy with a plain message, then recovered. Two programs replacing the file 2,360 times in three seconds caused no failed read in 1,180.
- Tags, ids, titles, descriptions, statuses and a project name holding HTML and scripts appeared as plain text. Nothing ran.
- 200,000 cards read in 205 ms. The page for 5,000 cards opened with the right counts.

Found, but not caused by this reader:

- The first start with 3,998 finished cards took 11 to 13 seconds, and once 53. Later starts took 0.1. The same cards in `agenttales.json` took 13. `src/shipped.js` saves its record once for each finished card.
- A very long title without spaces runs off the page. The shared styles don't break it.
- Two `set-status` commands at the same moment can lose one change in Task Master itself. The page shows what the file says.

Task Master can also take its online storage settings from environment variables. The reader can't see those, so an old local copy could show without a warning. That comes from the review and was not tried.
