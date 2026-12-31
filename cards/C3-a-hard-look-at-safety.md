---
id: C3
title: A hard look at safety
release: 0.3
size: L
needs: B2, B3, B4, B5, B7, D2, D3, D4, S3, S6, S7, C5
owns: SECURITY.md, test/security.test.js, docs/open.md, docs/later.md, docs/attacks.md, docs/looks.md, docs/boards.md, cards/L1-go-public.md, tools/without.js, src/server.js, src/git.js, src/read.js, src/config.js, src/cli.js, src/words.js, src/choices.js, src/answers.js, src/watch.js, src/shipped.js, src/commands/open.js, src/commands/status.js, src/boards/, web/looks/looks.css, menubar/window.test.js, test/help.js, test/app.test.js, test/answers.test.js, test/looks.test.js, test/looks-ink.test.js, test/shipped.test.js, test/boards/, site/demo/, docs/plan.md
state: done
---
# C3 · A hard look at safety

AgentTales reads private work and sends words to agents that can change code. One hole matters more than any feature.

## Build

- Attack it as another website, another program on the network, a hostile board, a hostile picture, a hostile project file, a hostile look and a hostile card title. Write down each attempt.
- Mend what's found, and keep each attack as a test. Look at headers, content types, SVG, paths, links, command arguments, the key, races and floods.
- Rewrite SECURITY.md so that each promise names the test that proves it. Add how to report a problem privately.

## Done when

- Every promise in SECURITY.md has a test that has been seen to fail without the protection
- No hostile text or file runs anything in the page or the shell
- `docs/open.md` asks for somebody outside to look. Nobody has yet, and nothing says otherwise

## Notes

Built on 30 December 2026. Corrected ownership first as planned. S6 was already done and shares the open questions page. See [the checks and results](../docs/attacks.md) and [what the owner can rely on](../SECURITY.md).

- Git used the project's own settings before the fix. The tests compare effective values, check the collector and checkout calls, try implicit bare discovery and use a rejecting hook with a stand-in commit. The network check inspects the listener before and after binding. No second machine or arbitrary project programs were needed.
- Linked pictures and notes used to escape the project. Large files, devices, pipes, impossible image dimensions and loose folder permissions failed the new checks. Six made-up boards kept their names, file contents, modes and modification times.
- Malformed text hid other questions, direction controls reached buttons and terminal escapes survived status. The long text case took 5.6 seconds before the fix and about 3 milliseconds afterwards in isolation on this Mac.
- A dropped stream leaked files. After 30 cancellations and 2,000 requests the descriptor count was within three of baseline. A swapped film and a malformed path returned 404. Twenty-five repeats of one press sent one answer. A second server initially received the words. Now it must report the expected name, which a dishonest local program could still fake.
- Clipping a whole question stopped the tall title crossing the button above. The map and choices surprised us. They needed protection too. Compared neighbouring pixels and focus outlines in Chrome at 375 and 1280. Looked at the demo and two neighbouring questions in both themes at both widths. Three optional Mac menu checks passed, including muted film and links.
- On macOS with Node 26.15 and Git 2.54, `node tools/without.js` reported 50 passed unchanged and 50 noticed across 45 promises. The corrected full check passed 625 tests and skipped 23. No outside reviewer or owner has tried this. No answers went to real boards. Safari, Firefox, other operating systems, real sign-in and a real board's delivery remain untried here.

### After review 1

The old tests still passed with six checks removed one at a time. Invalid pictures had hidden two gaps, and changing both a film's size and time let either check cover for the other. The revised tests use a real demo PNG outside the test home, change each part of the address separately, and replace the film with either its size or its time held fixed. Padded copies of the PNG test the per-file and total look limits separately.

All six cases failed with their own check removed and passed with it restored. Across the same 45 promises, `node tools/without.js` now reports 55 passed unchanged and 55 noticed. No application code changed in this round. Nobody outside the project has tried these cases.

### After review 2

- Integrated S7 at c194d41, kept both file board checks and rebuilt the demo. The plan check went from 11 clashes to zero.
- During review, a Backlog.md 2.1.1 reply on a made-up board ran a Git cleanup hook even though ordinary hooks were off. The stand-in saw the project's automatic maintenance and garbage collection settings before the fix. It now reads `false` and `0` from Git before committing. Removing either override fails the test.
- A missing picture used to stay missing even after a retry. The file board now resolves each path when the collector asks for it. With the board file unchanged and the test clock advanced eleven minutes, the empty result gained one picture. A late link to an outside picture and note contributed neither. The ten-minute retry interval for recent empty results is unchanged.
- All 59 checks passed unchanged and all 59 detected their missing protection across 46 promises. Looked at Ridgeline, two neighbouring questions and the late Stockwell chart in Chrome at 375 and 1280 in light and dark. Only agents have tried these cases. No outside review, real board delivery or other operating system was tested here.

### After review 3

Even a standard Git LFS filter could run a project's extension command. The new check first failed when a reply went through with that setting. Backlog.md replies now reject extension commands in project settings and included files. A stand-in still committed with all three standard filters configured. It refused an answer, a comment and feedback with extension commands present.

Across 46 promises, all 61 checks passed unchanged and detected their missing protections, including separate checks for Git LFS extensions and included files. The Backlog.md suite passed 35 tests and skipped the optional real CLI trial. Review used Backlog.md 2.1.1 on made-up boards. Nobody outside the project has reviewed this, and no answer went to a real board.

### After review 4

- Backlog.md can commit in a different repository from the one AgentTales reads first. On made-up boards, replies went through before the fix with an unsafe nested repository or two possible backlog folders. Now the checks follow the backlog, task, draft and completed folders and linked files to their real locations. An ambiguous choice stops the reply. A broken link used to show its path in the error during testing. It now gives a short explanation.
- A clean linked backlog explicitly named in the settings caught an overly strict first attempt. That case and a custom backlog both allowed a stand-in reply. At 375 and 1280 pixels in light and dark Chrome, the two-folder refusal stayed readable and the draft was still in its box.
- All 65 checks passed unchanged and detected their missing protections across 48 promises. The Backlog.md tests passed 37 and skipped the optional real CLI trial. Review used Backlog.md 2.1.1 on made-up boards. No outside reviewer or real board delivery was involved.
- Integrated C5 at c86ede2. Adding it to the prerequisites cleared both shared documentation clashes.

### After review 5 and a new plan

- Checking folders in advance missed Git calls in another worktree, a conditional include there, a submodule and a nested submodule. The first command test failed because there was no checked Git. All four new layouts and the Beads stand-in left a mark before the repair. Now the check follows each command, including Git’s calls into submodules. In ten layouts, plain Git left ten marks and the checked commands left none.
- On this Mac, Git 2.54 tried 71 settings against 31 command forms. Five plain Git controls ran their helpers. No checked command did. All 75 checks for the 51 promises passed unchanged and all 75 noticed their missing protection with `node tools/without.js`.
- With Backlog.md 2.1.1, tried an answer, a comment and feedback in every layout, with automatic commits off and on. No marker appeared in 60 attempts. Removing the search path guard reproduced the worktree failure. An ordinary answer and draft arrived offline. Two Beads 1.5.1 trials surprised us by needing the shared Git directory and current branch. All five passed after allowing those exact queries.
- At 375 and 1280 pixels in light and dark Chrome, the receipt explained that the reply was saved without a commit. The first wording asked for a second answer. The revised receipt gives the reason without asking again. The demo rebuild produced no changes.
- Items 1, 2 and 6 from the smaller faults on card #35 are covered here. The promises now link to the local address and ambiguous database tests, and the old folder scan that refused unrelated broken links is gone.
- Only agents tried made-up boards. No outside review, real board delivery, Linux, Windows, Safari or Firefox trial. The Windows test checks the search path only. On Windows, answer in Backlog.md itself for Git projects. Beads there gets the safety settings alone.

### After review 6

- The Git check missed all three new cases before the fix. A line break made part of a filter value look like a separate trusted setting. In a UTF-8 locale even a single invalid byte could hide a filter or hook name from Git’s search. The check now rejects multiline values before reading the list and matches names byte by byte.
- Plain Git left a marker in each of the three disposable repositories. The checked commands refused all three and left none. Across 51 promises, `node tools/without.js` reported 77 passed unchanged and 77 noticed, including separate removals of the two fixes.
- The board suites passed all 133 tests with Backlog.md 2.1.1 and Beads 1.5.1 on this Mac. Rebuilding the demo changed nothing. Integrated S3 at dafa3a0, kept both sets of open questions and cleared all three plan clashes.
- No real board received a reply. Nobody outside the project tried the changes. Windows, Linux, Safari and Firefox remain untested here.

### Verified at 980ea2b

A separate agent checked a clean clone on 30 December 2026, on this Mac, with made-up boards.

- `tools/check.sh`: 691 passed, 24 skipped, none failed. `node tools/without.js`: 77 passed unchanged and 77 noticed. All 51 promises link to a test and at least one removal.
- With Backlog.md 2.1.1 and Beads 1.5.1, whose downloads match their publishers' hashes: 71 and 62 passed, none skipped.
- Took away 18 more single parts. The linked test noticed 14. In three of the other four, a second guard or the rest of the code gives the same result. The fourth is the refusal of redirects for GitHub pictures. It works, but the test linked in SECURITY.md can't notice when it goes. "a late attachment, video and committed picture reach the page even on an old card" does notice. Linking that one too would settle it.
- Sent an answer and feedback through the real Backlog.md on 14 projects, 11 of them with settings or files that name a program in new ways, such as an include inside an include, Git LFS with a project's SSH command, and programs named `git` and `git-lfs` in the project. None ran. Plain `git add` ran it in six.
- Attacked a running copy with raw requests: 11 host headers, 7 methods, 30 addresses, 8 ranges, 8 forged answers and 8 odd bodies. All were refused or harmless. It replied in 8 ms with 500 unfinished answers open. Each unfinished answer that is dropped prints an error in the terminal, which is only noise.
- Opened a board made of tags, script links and shell commands at 1280 and 375. Nothing ran in the page or the shell. Its pictures from outside the project and its SVG were left out. A board of 40,000 cards with 1,000 questions opened in about 5 seconds.
- Two tabs answering at once sent one answer. Killed AgentTales halfway through sending. After a restart the receipt said to look at the card before sending again.
- Not tried: Windows, Linux, Safari, Firefox, the Mac window by hand, or an answer to a real board. Nobody outside the project has looked.

### Verified again at 8ed4551

The branch was put on top of `main` at dafa3a0, which left the program and its tests exactly as they were at 980ea2b. Another separate agent started over from a clean clone on 30 December 2026, on this Mac, with made-up boards.

- `tools/check.sh`: 691 passed, 24 skipped, none failed. `node tools/without.js`: 77 passed unchanged and 77 noticed. A script matched all 51 promises to an existing test and at least one removal. With Backlog.md 2.1.1 and Beads 1.5.1: 71 and 62 passed, none skipped.
- Tried settings inside a submodule and a second worktree that no filter check looks for: a file watcher, hooks and an outside diff program. Also a `.git` file that leads to another repository. Over 17 commands plain Git ran the submodule's file watcher 14 times, its diff program 6 times and its hooks 4 times. The checked Git ran none, and neither did an answer, a comment or feedback through the real Backlog.md. The second worktree's file watcher and the other repository's filter did not run under plain Git either, so those two prove little.
- `git()` in `src/git.js` would run a submodule's diff program if somebody asked it for `git show` or `git diff` in a project with `diff.submodule = diff`. Nothing in AgentTales asks for that. The commands it does use ran nothing. Whoever adds one should pass `--no-ext-diff --no-textconv`, as the collector does.
- Took away 7 more single parts. The linked tests noticed 5. The other two are second guards: the server refuses the same foreign answer before `src/answers.js` looks, and the Chrome test notices the missing frame check.
- Attacked a running copy with raw requests: smuggled lengths, folded and doubled hosts, five kinds of foreign request, 17 odd addresses and 8 bad answers. All were refused. Of 400 requests at once the Mac's own queue turned away 22, and the next reply took 8 ms.
- Opened hostile boards at 1280 and tall letters in seven forms, three of them new. No handler, script or unsafe link reached the page, and no letter left its question. A board of 50,000 cards with 2,000 questions opened in 2.5 seconds at 375.
- Four presses at once sent one answer through the real Backlog.md. A forged question inside the answer stayed part of the answer. Killed AgentTales halfway through sending. After a restart the receipt said to look at the card, and the same press again sent nothing.
- Not tried: Windows, Linux, Safari, Firefox, the Mac window by hand, or an answer to a real board. Nobody outside the project has looked.
