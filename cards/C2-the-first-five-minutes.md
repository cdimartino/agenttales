---
id: C2
title: The first five minutes
release: 0.3
size: M
needs: D1
owns: src/commands/open.js, src/commands/doctor.js, src/commands/add.js, src/commands/remove.js, src/commands/status.js, src/first-run.js, src/boards/index.js, src/boards/kangentic.js, src/boards/backlog.js, src/boards/file.js, web/app.js, web/head/, web/projects/, web/empty/, web/all/, docs/boards.md, test/first-run.test.js, src/watch.js, README.md, CHANGELOG.md, docs/plan.md, docs/later.md, docs/open.md
state: done
---
# C2 · The first five minutes

Somebody new runs one command. They should see their own project, or know exactly why not.

## Build

- With no board found: what was looked for and where, what to do for each kind of board, and a way to the demo. On the page and in the terminal.
- `agenttales doctor` gives one line for each check and the next thing to do. It can print a report to paste in an issue, with no names, paths or words from the person's work.
- **All boards**, the first page: every board AgentTales knows, whatever tool it's in and whether or not it has cards, finished or going. It can be sorted by what needs you, by name and by what changed last, and found by typing. Each project's page has a way to the others. A board that's hidden or can't be read is still named there, with the reason and how to bring it back. None is ever left out in silence.
- A nudge, once and easily dismissed, to add the skill when finished cards have no evidence.

## Done when

- Tried from an empty home folder with each kind of board, with none, and with a broken one
- A fresh agent given only what the screen says gets to its own project in under five minutes. Say it was an agent
- With Kangentic, Backlog.md, a file, an empty, a hidden and a broken board together, the first page names all six. A test fails if a board is found and not named
- The report holds nothing private, checked by a test with telling names

## Notes

All boards keeps empty and finished projects alongside active ones. It names hidden, missing and unreadable boards, explains how to recover them, and links projects to each other. The first remove hides a board. The second forgets an added folder. Add restores by folder, address or name. The page remembers sorting and dismissal of the skill suggestion in this browser. It clears the search on reload.

The card originally covered only the page and two commands. Discovery had already discarded the missing boards by then. As planned, the watcher now keeps the previous list through failed reads and notices settings changes on its three-second poll. The shared server change is confined to the response for `GET /api/projects`. No change to answers.

### What we tried

- On macOS with Node 26.15, started the real command in five fresh homes with both home overrides removed. Checked the terminal, API and Chrome. Repeated by hand with made-up boards. With none, saw “No boards were found yet”, both search locations, the three instructions and the demo command. Kangentic said “2 of 7 done, 1 being worked on, 2 paused”. Backlog.md and a file each said “0 of 0 done”. Damaged JSON gave “Check the JSON in agenttales.json at line 1” and exit 1.
- Three fresh agents, no people, one trial each. They received the launch command, their folder and relayed terminal and page text. Two checked folder listings for the markers on screen. From launch to the first matching project at `/api/projects`, including relay time, a twelve-task Backlog.md took 24.1 seconds, a hidden Kangentic project 48.2 seconds and a broken file 42.1 seconds. All three confirmed their result on the page. The last agent found the invalid state on card 3. It did not repair or edit the file.
- The six-board test counts names on the page and in the API. Removing either a hidden board or a project without a database in scratch made the discovery test fail. Dropping the second list, skipping the sort and replacing unchanged rows each failed the browser test. Read-only discovery with scratch settings counted 16 found, 16 shown, none left out.
- Reports from two homes with different words were byte-identical. Both privacy tests caught deliberate leaks of a board error and a custom tool name. The regular doctor output includes names and paths. Share only the report after reading it.
- Inspected the demo, empty page, six boards, project links and skill suggestion in light and dark at 375 and 1280 pixels. Chrome checks include search, sorting, keyboard focus, hostile text, no horizontal overflow and dismissal with storage disabled.

### Surprises and limits

- Backlog.md 2.1.1 created a tasks folder for both default and custom locations. A fresh checkout can lack that empty folder. Losing it while answering a question must still stop the answer.
- The hidden-board trial relied on the single matching tool. Directions now mention restoring from the project folder too. The broken-board trial exposed misleading zero counts. The header now warns about incomplete figures and omits totals when no cards could be read.
- A damaged index at cold start can only be named as a tool problem. A running page keeps its previous list. A real newcomer, Windows and Linux remain untried. See [the question for people](../docs/open.md).

### After the first review

- Reproduced all three required fixes before changing the code. An unrelated empty `docs` directory no longer blocks `add docs`. A real board in that directory still wins. A board hidden, moved away, forgotten and put back now appears on the first `add`. The surprise was that forgetting a missing folder left a hidden key that discovery could only see after the folder was added again.
- Both `backlog` and `.backlog` links to a shared folder showed one task. A custom directory that escapes the project is still rejected. A running page kept the previous task and a warning across rediscovery when the tasks folder disappeared. Restoring it cleared the warning.
- A tool that detects folders and also finds projects by itself now keeps unregistered projects hidden on a second remove. The README points to the exact command to forget an added folder because a shared name can change its address.
- Six new regression tests passed. Chrome kept keyboard focus when a row changed, and All boards displayed December 20 for a date-only December 20 in New York. Inspected the empty page, six boards and project links in both appearances at 375 and 1280 pixels. The timed trials above were the original three agent runs. No person tried these changes.

### After the second review

- On this Mac the same folder could have two spellings even after resolving its path. The new test caught a hidden `boats-2` after running `add boats` beside `Boats`. Using the spelling on disk left one project, no hidden copy and one saved folder. The test skips file systems where the two names refer to different folders.
- A second test caught `doctor` calling a directory named `config.json` healthy. It now gives recovery steps and the report says “Settings damaged”.
- Inspected 20 views in Chrome at 375 and 1280 pixels, light and dark. All boards named six projects before and after restoring Boats. The empty page, links and skill suggestion fit both widths. No new timed trials or tests with people. Windows and Linux remain untried.

### Verification

Checked 4b3d00e from a clean clone on 30 December 2026, on macOS with Node 26.15 and a load average near 60. All boards were made up.

- `tools/check.sh` passed (302 passed, 17 skipped, 0 failed). It also passed when merged with that day's `main` at 81b90b1 (326 passed, 18 skipped, 0 failed). The skips are the menu bar, login and real-tool tests that must be asked for.
- Started the real command in empty homes with none, Kangentic, Backlog.md, a file and a broken file. Each named the project, or said where it looked and what to do. A project made by a fresh `backlog init` (scratch install) was found too.
- One fresh agent, not a person, went from launch to its own Backlog.md project at `/api/projects` in 12 seconds using only the terminal's words. Its starting context included this card, so it was not fully naive. It noted that the starting terminal keeps saying “No boards were found yet” after an `add`, that nothing there says to use a second terminal, and that nothing says what goes in `agenttales.json`.
- Six boards together: all six named in the terminal, the API and the page, dark at 1280 and light at 375 pixels. Sorting, search and restoring by the printed command worked. Seven deliberate faults each failed `test/first-run.test.js`: hidden boards skipped, a missing database skipped, “Not shown”, empty or broken rows dropped from the page, and a tool's name or message in the report.
- The report leaked nothing with 12 odd or damaged settings files and telling words in them.
- 408 boards, one with 20,000 cards, and names holding markup or 3,000 letters: all listed, no script ran, no sideways scroll, search and sort within 20 ms. Damaged settings, a damaged Kangentic index and a moved folder on a running page kept or named every board. Ten kills during `add` left valid settings.
- The skill suggestion appeared for bare projects and not in the demo. “Not now” hid it on a second project too.
- **Known limit:** `add` reads the settings, waits for every tool, then saves. Two started in the same instant both say “Watching” and one can be lost: 9 of 24 pairs here, 2 of 24 on `main`. No pair started 20 ms or more apart lost one. With a made-up tool that takes 1.5 seconds to answer, starts 0.7 seconds apart lost one in 3 of 3. A tool that waits on a network would make this matter. Reading the settings again just before saving would shrink it. Running `add` again puts the folder back.
