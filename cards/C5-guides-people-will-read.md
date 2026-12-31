---
id: C5
title: Guides people will read
release: 0.3
size: M
needs: B1, B2, B3, B4, B7, C2, D2, D3, D4, S7
owns: README.md, docs/guide/, skills/show-what-shipped/SKILL.md, test/guide.test.js, site/_tools/links.json, docs/open.md, docs/later.md
state: done
---
# C5 · Guides people will read

The README has to say what this is in ten seconds, and the guides have to answer the next question.

## Build

- Include Ctrl+C and `agenttales demo --remove` in getting started.
- README: what it is, one picture, one command, what it does, the boards, how agents help, privacy, and what it won't become. In the manner of well-liked agent tools. Nothing it can't do yet.
- `docs/guide/`: getting started, one page for each board, showing what was shipped, having a look made for your project, starting at login, and when something's wrong. Short, with real output.
- Plain words, sentence case, British spelling. No hype.

## Done when

- Every command in the README and guides has been run as written, and does what they say
- All links work, checked by a test
- No feature is described that the tests don't cover

## Added at the owner's request, 30 December 2026: outcomes for people, not "without reading code"

The owner agreed that the line in `skills/show-what-shipped/SKILL.md` which says the project's owner "can see the result without reading code" should be reworded. AgentTales is about seeing what came of the work, told for people. It never sells not reading the code. The landing page now says: "See what changed for the people who use it".

- Reword that skill's description and its first lines (3 and 9) to match, and keep what makes an agent choose the skill at the right moment. `skills/show-what-shipped/SKILL.md` is in this card's `owns` for this.
- Search the whole app, README, guides, skills, command help, menu bar and features page for the same idea in other words, and reword each place that sells it. The front page is being made with the owner elsewhere: leave it.
- `docs/DELIVERY.md` tells agents who the owner is. It sells nothing, so leave it.
- Promise nothing about showing code or links to it beyond what the page does today. A setting for that comes in a later release (B8).
- **Done when** the notes list each place, with its old and new words, and no place found by the search still sells it.

The demo's projects are Ridgeline, Stockwell and Switchover. Use them in every example.

The getting started guide and the README show the command that removes the demo projects (S7).

## Notes

### What changed

The 90-line README opens with Ridgeline and one command from a checkout. The guide index leads to eleven short pages, including all six boards. Both starting points explain Ctrl+C and demo removal. The sample file uses dates the ordinary reader accepts. Copying a demo file as it stands would leave the reader with dates in days ago.

| Place | Old words | New words |
|---|---|---|
| README, opening paragraph | Agents can finish more in a day than you can follow, so it reads the board you already use and turns it into a page for the person whose project it is | AgentTales reads the board you already use and gives each project a page. See what changed for the people who use it, in plain words and pictures. Questions for you come first. |
| `skills/show-what-shipped/SKILL.md`, description | so the project's owner can see the result without reading code. | so the project's owner can see what changed for the people who use it. |
| Same skill, opening paragraph | The owner sees finished work on an AgentTales page. They haven't read the code or the plan. When a task is done and checked, before you hand it on, save what came of it. | Show the project's owner what changed for the people who use it. When a task is done and checked, save the result on its AgentTales page before you hand it on. |
| Same skill, where to run it | from anywhere in the project or its worktrees | from the project folder. With Git you can also run it in a subfolder or worktree. |

The “Use when finishing” sentence matches the original exactly. Searched again for avoiding code, diffs, commits, technical knowledge and keeping up. No further sales claims in the app, command help, guides, skills, plugin, menu bar, examples or features page. Left the front page and DELIVERY alone as requested. The landing-page brief states the rule, “Without writing code” in boards describes a file format and “non-coder” in open describes a trial.

### Checks on 30 December 2026

- On macOS with Node 26.15, all 18 guide checks passed in 6.75 seconds in one run. Times varied with load. The README and guides have 41 command occurrences, 28 distinct commands and 17 output blocks. The runner uses a new home per page, a free port, a recorded browser request and a real local HTTP read. It sends SIGINT, checks the exit and compares output with variable ports shown as 4870. The four manual exceptions are below. The command runs use a Unix shell environment and skip Windows.
- Real scratch projects with Backlog.md 2.1.1, Beads 1.5.0 and Task Master 0.43.1 each showed one task. The printed add lines matched. `backlog task list` showed the task in progress. Task Master ran with networking denied and reporting switched off after initialisation. No real board received a message.
- Claude Code’s two plugin commands installed both skills in a fresh configuration. The slash in `./` matters. The login commands, including `agenttales login on`, ran with a stand-in launchctl that started the generated script and stopped it. The separate real launchd trial passed all 34 login tests in 185 seconds, including restart and removal.
- The GitHub example ran with a stand-in gh, including the initial wait and a successful read. With real gh, substituted the public Backlog.md repository. Adding and hiding worked. No live copy came through, and AgentTales blamed the hourly limit. Verification found the real cause, below. Added the retry explanation. No new sign-in or change to any remote.
- Local links, picture sources, exact case and section names are checked offline. External destinations must match the site list. HEAD requests following redirects returned 200 for Node.js, Kangentic, Backlog.md, Beads, Task Master, GitHub CLI and the Codex skills guide.
- The coverage table checks 30 section headings and three feature bullets against named tests. The board table matches the six readers and their reply support. Reviewed local Markdown renders at 390 and 990–1040 pixels in light and dark. Shortened the JSON to fit the narrow view and split the long save command. These were local previews, not a live GitHub rendering.
- Saw the wording check name README line 5 and skill lines 3 and 9. Changing “finishing” to “starting” failed the trigger check. Link faults reported missing files for a bad name and wrong case, “bad heading” and “unlisted”. Changing “done” to “finished” in the example or “For you” to “For someone” in the scratch program failed the output comparison. `agenttales ad` and an unknown tool gave “unlisted command”, `--red-only` gave “unknown” and omitting HOME gave “unsafe home”. An extra section gave “uncovered”, a renamed test gave “missing test” and deleting the Beads row failed with “Beads”.
- No person tried the ten-second introduction or an unaided setup. Both trials are in `docs/open.md`. No independent agent comprehension or skill selection trial was run. The exact trigger check measures wording only. No fresh OS sign-in was tried.

### For later cards

S3 can point the site’s Guides link at `docs/guide/` and remove the reader registration step on the features page. Discovery is automatic. S4 can reuse the address list. C4 should check the packaged guides and repository field before publication, then switch to the npm demo command when available. A local global install can change the checkout’s executable bit, so the test installs a copy.

### Verification on 30 December 2026, at 09f580c

Clean clone, macOS, Node 26.15.

- `tools/check.sh` passed: 656 tests, 633 passed, none failed, 23 skipped. The real launchd trial passed separately, 34 of 34 in 172 seconds.
- Every `sh` block in the README and guides ran exactly as written through `/bin/sh` in scratch homes, and the output matched. Only `OWNER/ridgeline` was replaced, as the GitHub guide asks. That includes the four manual commands: both Claude Code plugin commands, `backlog task list` with the real tool, and `login on` with a stand-in launchctl. Beads 1.5.0 and Task Master 0.43.1 were real too.
- **Correction on GitHub.** The limit wasn't used up. In a scratch `HOME`, `gh` can't reach its sign-in in the Keychain and asks without one. GitHub answers with a limit of 0, which AgentTales reports as “hourly limit is used up”. With the real `HOME` and a scratch `AGENTTALES_HOME`, the public Backlog.md repository appeared in 14 seconds: 201 of 274 done. `remove` hid it.
- All seven outside addresses returned 200. The Codex one now redirects to `learn.chatgpt.com`.
- Eleven of twelve planted faults failed the guide test: a misspelt command, wrong output, a bad heading, wrong letter case, a missing picture, an unlisted address, an uncovered heading, a wrong answer policy, the old wording, a changed skill trigger and a missing guide. A `bash` block still passes unseen, as the review says. The guides have none.
- Two demos at once: one killed hard, `demo --remove` cleared only that one, and the other kept answering. Spaces and quotes in a folder name, adding twice, saving twice, two saves at once, a wrong card, a missing picture and broken JSON all behaved or gave a clear message. The report named no project or path. A board of 3,000 cards opened, and markup in names stayed as text.
- `shipped` is refused where the project sits inside a larger Git repository, as the review says. Adding `--project` works.
- Two wider searches in other words found no place that still sells not reading code.
- The README's picture shows 7 finished cards on Ridgeline and Kangentic as its board. The demo now shows 8 and agenttales.json. S3 remakes the pictures.
- Found outside this card: `agenttales status` prints control characters from a card title straight to the terminal (C3), and the GitHub message above should say that `gh` isn't signed in.
- Not tried: a person reading any of this, Linux, Windows and a fresh sign-in.
