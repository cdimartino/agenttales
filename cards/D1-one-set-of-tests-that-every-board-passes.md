---
id: D1
title: One set of tests that every board passes
release: 0.4
size: M
needs: B2, S1
owns: src/boards/index.js, src/boards/backlog.js, src/boards/file.js, src/boards/kangentic.js, src/answers.js, src/watch.js, web/ask/, docs/boards.md, docs/agents.md, SECURITY.md, README.md, site/index.html, site/features.html, test/boards/, test/boards.test.js, test/answers.test.js, test/help.js
state: done
---
# D1 · One set of tests that every board passes

More boards are coming. Each should be one file that can't break the others, written by somebody who has never met us.

## Build

- Boards are found by their files, with no list to edit. One set of tests runs against every board: the shape of what it returns, read only, plain errors, an empty board, a huge one, and a broken one.
- Answers for Backlog.md, sent through its own command (its MCP server is gone since 2.0) and never by writing its files. Look up how it works today.
- docs/boards.md walks through a new board from an empty file to passing tests.

## Done when

- The three boards of today pass, and a deliberately bad board fails with a message that says what to mend
- A fresh agent given only docs/boards.md makes a working board for a made-up tool. Say in the notes that it was an agent and not a person
- An answer reaches a scratch Backlog.md project and is seen there

## Notes

### Board checks

AgentTales finds each reader by its file. Existing project addresses keep their order. A slow or faulty reader is reported separately, and a bad card no longer stops picture collection for later projects.

On macOS with Node 26.15.0, `node --test test/boards/` passed 58 checks with the opt-in trial skipped. The same suite checks the three readers for unchanged files, stable project keys, card fields, stamps, and empty, large, damaged and missing projects. The original readers failed eight checks, including a damaged database, a missing file that exposed its path and an unreadable folder that looked empty.

For 5,000 cards, best of three in ms at a one-minute load average of 70.73, the limits were 3,000 for read and 300 for stamp.

| Reader | Read | Stamp |
|---|---:|---:|
| Kangentic | 6.8 | <0.1 |
| Backlog.md | 289.7 | 34.0 |
| agenttales.json | 2.1 | <0.1 |

A good fourth reader passed in a child process. Nine separate mistakes each exited 1. One actual diagnostic was

> Card 3 (“Rain”): state is “finished”. Use done, doing, todo or planned.

### Guide trial

The Jotter walkthrough runs as a test, including the quoted errors and the add and status commands. The independent Pegboard trials used fresh Codex agents, not people. Each received only the guide and a short specification of the made-up tool in a stripped checkout with no other reader or history.

The first agent passed 13 tests on its second run. The first run failed on broken and missing projects because the error began with “Cannot read”. The guide now explains which phrases trigger that check.

The second fresh agent passed all 13 tests on the first run with the revised guide. Both agents changed only their reader and test files. Both matched the four hidden cards specified before the trial, including a missing title, an unknown active rail, seconds since the epoch including zero, and a blockedOn question. Both gave the expected status JSON with one finished, two in progress and one waiting out of four cards. Neither tried to guess whether an agent was working.

### Answers

Backlog.md 2.1.1 records open questions itself. AgentTales sends replies through its command, comments on a task waiting by status alone and creates a draft for feedback. The page explains that sending starts no agent. A scratch browser trial caught a brief stale question after delivery. The page now refreshes immediately, and refuses a stale form when the next question has appeared.

The command can fetch from Git and upgrade project files. AgentTales blocks Git transports, ignores `BACKLOG_CWD`, skips commands inside the project and checks the version and project format before sending. A stand-in checked hostile text as a single argument, double presses, refusal, timeouts and unconfirmed delivery.

The opt-in trial sent Radio through `/api/answer` and read it back on TASK-1 with `backlog task view TASK-1 --json`. The words and reference matched, needsFeedback was false, one feedback draft appeared and a local remote branch stayed unfetched. Repeat with `AGENTTALES_TRY_BACKLOG="$PWD/build/scratch/backlog/node_modules/.bin/backlog" node --test test/boards/backlog.test.js` after installing backlog.md@2.1.1 under build/scratch/backlog.

Inspected the question and receipt at 375 and 1280 pixels in light and dark, plus the revised site entries. No person tried the guide or the answer flow. No real project or live agent received a message. Windows and Linux delivery remain untried.

### First review

A comment changes the last edit date. Using it for a Blocked task’s waiting time made the receipt disappear as soon as the answer arrived. We now use the last matching status transition and leave the time out when there is no history. The stand-in changes the edit date on every comment. Tests check that the receipt still matches with and without history, and that replaying one press makes only one comment.

Backlog.md 2.1.1 also accepts a whole example question in a comment. The reader now ignores comment blocks. Before the fix the real trial picked the copied Q9. Afterward it picked Q1, confirmed Radio on that question and found no open question left. Tests also cover a comment alone and one after an answered question.

The sender refuses data formats older than 2.0.2, the format tested with 2.1.1. Future migration rules are unknown. A version check timeout now explains that the command failed before sending. A failed read says the board is unavailable and keeps the draft. Checked both the unreadable-board form and a real scratch Blocked receipt in muted Chrome in light and dark at 375 and 1280 pixels. The receipt survived 5.2 seconds of polling and four fresh page loads.

The walkthrough passes even with Jotter installed. The second agent’s 13 Pegboard tests and the hidden sample passed again. The scratch copies are in `build/scratch/node_modules/{first-trial,second-trial}` to exclude them from normal test discovery. Run `node build/scratch/judge.mjs` to repeat the second hidden check. No person or live agent tried the changes.

### Second review

Answering the last question can leave a task Blocked. The page then treats the status as a different question. Before the fix the receipt vanished both in that case and when another question arrived. A browser test now checks that the current receipt appears once beside the question and that an earlier reply stays under “What you sent” after either change.

On a scratch Blocked task, Backlog.md 2.1.1 showed one answer, Radio, and needsFeedback was false. The page kept the receipt through 6.2 seconds of polling and four fresh loads at 375 and 1280 pixels in light and dark. No person or live agent tried it.

A blank project name also hid a neighbouring project. We now trim names and fall back to the folder name. Another test checks that a refusal ending in a full stop gets only one on the page. The full check passed 231 tests with two opt-in trials skipped.

### First verification: failed on one point

Ran 916f3ca from a clean clone on macOS with Node 26.15.0, at a load of 73 to 120. `tools/check.sh` passed 231 tests with two opt-in trials skipped. `test/boards/` with the real Backlog.md 2.1.1 passed all 69.

**To mend.** One bad card from one reader hides every project. Take the guide’s Jotter, build `cards` with `lines.map(…)` and add `if (state === 'dropped') return;`. All 16 tests in `jotter.test.js` and `all.test.js` pass. Watch a good Backlog.md project and a Jotter project holding `1 todo Sail` and `2 dropped Anchor`. Expected the Backlog.md project as before and a problem on Jotter. Instead `/api/projects` gives 500, the home page is empty and says “AgentTales isn’t running”, and `agenttales status` prints only “Cannot read properties of undefined (reading 'waiting')” and exits 1. It also happens when the row is added while the page is open. `cards` given as an object does the same. A reader that throws `null` or returns a promise that rejects ends the whole program, though the shared tests do catch the promise. The cause is in `src/watch.js`, where `read()` keeps whatever it is given and `summary()` trusts it. The fault was there before this card, but the card promises that one file can’t break the others.

What held:

- All three readers pass, and nine spoiled boards fail with the repair.
- A third fresh agent, not a person, had only the guide and a made-up CSV tool called Loombook in a stripped copy. Its reader passed 13 tests on the first run and matched a hidden sample with quoted commas, a line break in a question, an invented stage, an idea and a date of zero. It noted that the guide doesn’t say `probe` prints `undefined` once a board is complete, or that a project name kept inside a damaged file must not make `find` throw.
- Pressed Radio on the page. `backlog task view TASK-1 --json` showed the words, the author AgentTales and needsFeedback false. A reply full of shell and HTML characters arrived on a Blocked task as plain text.
- Two tabs answering one question, one press sent three times, and four sends at once each left one answer. Killed the server in the middle of a send. After a restart the page showed the answer as sent, and the same press didn’t send it again.
- Another origin and an unlisted choice were refused. Windows line endings, binary, empty, linked and unreadable files gave a board or a plain error.

Smaller limits. A 500 KB task file of nothing but opening section markers takes 4 to 8 seconds to read, and 20,000 tasks took 9. The server waits meanwhile, but only when a file changes. A null byte in an answer is refused with Node’s own wording.

No person, live agent, Windows or Linux was tried.

### After first verification

A reader can pass its example tests and still leave a hole in the list when it skips an unfamiliar row. The new regression reproduced HTTP 500 and empty status output with one skipped card beside a good Backlog.md project. AgentTales now checks the list and the fields used on the home page before replacing a project’s last good copy. The home list returns 200 and status prints the good count and the problem on card 2. It still exits 1 to signal the problem.

Tests also cover a non-list, a sparse list, a bad title, throwing null and rejected promises from read and stamp. A failed read leaves the previous stamp alone and retries even if the file returns to that stamp. A malformed project entry no longer hides the other projects from the same reader. The guide explains skipping rows, falling back to the folder name and the final output of probe.

Replayed the verifier’s dropped Jotter row in four open pages, light and dark at 375 and 1280 pixels. Backlog.md kept showing two of three done. Jotter kept its one good card and named the bad row. All four pages cleared the warning and showed both cards after the repair without a reload. The full check passed 240 tests with two opt-in trials skipped. Both Pegboard readers passed their 13 tests again, and the second still matched the hidden sample.

No person or live agent tried this. The limits on very large Backlog.md files noted above remain.

Rechecked with the verifier’s Jotter reader installed by filename. The list returned HTTP 200 on all four requests, from a broken first load through repair, another dropped row and recovery. The status command printed the good Backlog.md count alongside the Jotter problem. A separate restart test sometimes saw the new script before the answer form existed. It now waits for the box before reading the receipt and still checks that only one answer was sent. These were automated checks only.

### Second verification: verified

Ran 154ab36 from a clean clone on macOS with Node 26.15.0, at a load of 16 to 35. `tools/check.sh` passed 240 tests with two opt-in trials skipped. `test/boards/` with the real Backlog.md 2.1.1 passed all 78.

- **Boards and mistakes.** The three readers pass. Of 15 spoiled copies of the guide’s Jotter, all exited 1, and 14 named the repair. A key that changes on every call gives only “Expected values to be strictly deep-equal”.
- **The earlier fault.** Ran the real server and `status` with ten faulty Jotter files beside a good Backlog.md project: a hole in the list, an object for cards, a thrown null, rejected promises from `find`, `stamp` and `read`, a wrong or holed project list, an object for `about`, and a file that throws on loading. The good project kept its count and the list stayed at 200 every time. In the browser the bad row was named, and the project recovered after the file was repaired.
- **Guide.** Followed it from an empty file, and every quoted message appeared. A fourth fresh agent, not a person, got a stripped copy, the guide and a made-up journal tool called Tideline. Its reader passed 18 tests on the first run and 19 after it added one. It matched a sample it never saw, with Windows line endings, a time of zero, dropped, reopened and untitled jobs, an unknown event and two kinds of damage. The project’s AGENTS.md was also in its context.
- **Answers.** Pressed Radio on the page. `backlog task view TASK-1 --json` showed it from AgentTales with needsFeedback false. Four sends at once left one answer, and one press sent three times left one comment. Killed the server in the middle of a send. After a restart the answer showed as sent, and the same press added nothing. Shell characters, HTML and a leading `--status=Done` stayed text. Another origin, host or key, an unlisted choice and an old question were refused.
- **Odd and large.** Windows line endings, binary, empty, linked, unreadable and deeply nested files gave a board or a plain error. 20,000 tasks took 1.3 seconds to read. The owner’s boards, read only with a scratch home, gave 17 projects and 730 cards with no problems or shape mistakes.

Small limits, none reachable from today’s three boards:

- The shared tests accept a `todo` card with `working: true`. `status` then says “-1 paused” for that project. The guide should say that only a doing card can be working, and the tests should refuse the rest. The fourth agent found this, and it matters for the next boards.
- A reader that gives a BigInt for `about` still makes the project list return 500, and one that throws from its own timer ends the program.
- The guide doesn’t say which wins when a tool calls a card both working and waiting, or what `step` to use when the tool names none.

A task file that starts with a byte order mark is left out without a word, much like the damaged headers in later.md. A null byte in an answer is still refused in Node’s own wording. No person, live agent, Windows or Linux was tried.
