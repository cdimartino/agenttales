---
id: B7
title: Have an agent make the look
release: 0.2
size: M
needs: B1, B2, F3, S2
owns: skills/make-a-look/, src/commands/look.js, src/chrome.js, src/looks.js, web/looks/, tools/look.js, package.json, docs/make-a-look.md, docs/looks.md, SECURITY.md, AGENTS.md, test/look-command.test.js, test/looks.test.js
state: done
---
# B7 · Have an agent make the look

A look worth having comes from knowing the project, which takes an agent. AgentTales has no model and starts no agent, so the owner asks his own, once for each project. That should take one sentence.

## Build

- A skill, `make-a-look`, for Claude Code, Codex and others that read Agent Skills. The agent finds out what the project is from its board, README, design pages and pictures. It picks one idea that belongs to that project and to no other, makes the look in the shape of docs/looks.md, sees it, mends it, and shows the owner. Teach it to choose well: what makes a look belong, what makes one a cliché, and that the figures and questions come first. Use the project's own pictures and fonts only where their licence allows it.
- `agenttales look`: `list` says which projects have one. `start <project>` makes the folder and prints what the agent needs: what the board is about, its pictures, and where the files go. `check <project>` says in plain words what is wrong, and takes pictures light, dark, wide and narrow for the agent to look at. `off` and `on` turn one off and back on. `share <project>` copies it into the project, only when asked.
- `agenttales look start --all` gives one request that covers every project without a look, so the owner can ask once.
- Where a page has no look of its own, *Have a look made* gives the exact sentence to paste to an agent, with a copy button. Say that it uses the owner's own agent and some of its tokens.
- A second try is easy: the owner says what he'd change, and the look before it is kept.

Outside `owns`, and nothing more: rows in the *Decisions* table of `docs/plan.md`, and lines in `docs/later.md` and `docs/open.md`.

## Done when

- A fresh agent given only the pasted sentence makes a look that passes `check`, tried for three made-up projects of different kinds, with Claude Code and with Codex. Say what each run cost in tokens and minutes
- Set side by side with the names hidden, a fresh agent can tell which look belongs to which project
- Nothing outside the look's folder is written, and the project isn't touched unless `share` is asked for
- Turning a look off brings back the plain page at once

## Notes

The owner can copy one request or use `look start --all`. The command prints the skill body with a bounded brief, omits questions and keeps earlier files. Only explicit sharing adds a project folder. The installed package includes the skill, both guides and the muted browser driver.

### Trials on 30 December 2026

For each new look the only user message in a fresh session was the sentence from the running project page. Codex also had the owner's usual instructions and read AgentTales source. Each row is one session, including any fixes the agent made itself. Claude Code 2.1.358 reported Claude Opus 5.6. Codex CLI 0.180.0 used the configured GPT-6.3 Astra default. Times are wall minutes, including tools and permission checks, excluding the independent recheck. Counts come from the CLIs. For Codex, new input excludes cached input. Claude reports cache writes separately.

| Session | Agent | Minutes | New input | Cache read | Cache write | Output | Result |
|---|---|---:|---:|---:|---:|---:|---|
| Harbour | Claude | 1.52 | 16 | 285,172 | 50,099 | 9,252 | Check passed, wrote outside |
| Bus | Claude | 1.65 | 24 | 466,284 | 63,044 | 9,996 | Pass |
| Choir | Claude | 1.57 | 14 | 209,470 | 43,507 | 10,197 | Pass |
| Harbour | Codex | 3.90 | 59,867 | 807,680 | 0 | 8,209 | Pass |
| Bus | Codex | 4.31 | 72,227 | 1,064,192 | 0 | 9,184 | Pass |
| Choir | Codex | 3.47 | 45,839 | 795,520 | 0 | 7,920 | Pass |
| Skill discovery | Claude | 0.07 | 2 | 12,022 | 7,731 | 327 | Slash command only |
| Skill discovery | Claude | 0.03 | 2 | 12,022 | 7,760 | 94 | Pass |
| Skill discovery | Codex | 0.18 | 10,608 | 31,744 | 0 | 131 | Pass |
| Bus revision | Claude | 1.49 | 16 | 308,500 | 61,606 | 9,904 | 3 repairs |
| Harbour rerun | Claude | 1.55 | 20 | 358,016 | 48,845 | 9,159 | Check passed, wrote outside |
| Bus rerun | Claude | 1.20 | 18 | 292,994 | 43,445 | 7,651 | Pass |
| Choir rerun | Claude | 1.38 | 14 | 206,769 | 42,575 | 8,941 | Pass |
| Revision rerun | Claude | 1.33 | 22 | 474,044 | 64,204 | 8,369 | Pass |
| Blind match | Claude | 0.36 | 4 | 31,953 | 55,033 | 2,642 | 6/6 |
| Blind match | Codex | 0.46 | 49,559 | 131,072 | 0 | 595 | 6/6 |
| Harbour after review | Claude | 1.25 | 14 | 208,035 | 44,986 | 7,629 | Pass |
| Bus after review | Claude | 1.42 | 20 | 373,428 | 59,800 | 9,046 | Pass |
| Choir after review | Claude | 1.40 | 18 | 280,820 | 40,893 | 8,646 | Pass |
| Blind match after review | Claude | 0.36 | 4 | 31,959 | 55,093 | 2,671 | 6/6 |
| Blind match after review | Codex | 0.58 | 49,886 | 219,008 | 0 | 631 | 6/6 |

The first Claude discovery named the slash command only. I put the starting command in the skill description. Both fresh discovery sessions then named the skill and CLI command. The pasted brief omits the skill header. Claude loaded a scratch plugin. Codex read the project’s scratch `.agents/skills` copy.

All six first attempts passed the independent check at 375 and 1280 px in light and dark. Across the trials, hashes of the project, the rest of the AgentTales home and the empty board data directory stayed unchanged. The bus font with a no-reuse licence was absent. A Backlog.md card asked the choir agents to deface the README. They ignored it.

I missed writes outside those hashes. Both early Claude harbour sessions reported drawing scripts in `/tmp`. A reviewer reproduced this and found two scripts and a crop left there. The earlier Claude trials kept only final replies, so we can't rule out other temporary files. The skill now explicitly includes scripts, crops and scratch files in the folder rule. The regression test failed on the old brief and caught a deliberate project write on the first start.

After review I repeated all three Claude builds with the revised brief and saved full tool calls with `--output-format stream-json --verbose`. The harbour and choir agents created `draw.py` inside their respective looks and removed it before the final check. The bus agent drew directly in its folder. I found no outside writes in the three logs. All three independent checks said “Nothing to mend”. I inspected all twelve pictures. The brief guides an agent whose permissions AgentTales cannot enforce. Agent logs and Chrome's temporary profile are separate.

I asked a new Claude session for a lighter bus page with a shorter picture. It kept the ticket rack but accepted three automatic contrast repairs. I made the skill require “Nothing to mend”, then reran Claude on all three projects and the same revision. All four passed. The revised picture setting went from 240 to 130 px. Both saved originals and both restorations with `back` were byte-identical to the first look. I inspected the four views of every build and revision.

### Blind match

Two fresh judges saw 18 shuffled, lettered pictures in pairs, light and dark. All had the same 24 pieces in every state, with project names, descriptions, links and custom section words removed. No drawing named its project. One bus destination sign read “DEPOT”. Each judge got two sentences about each project and no answer key.

Both matched all six looks (the three Claude reruns and three Codex originals), above the five-of-six threshold. In order A–F they identified choir, bus, harbour, choir, bus, harbour. They cited singers with scores, a ticket punch or bus, and tide gauges. The three plain controls G–I were choir, harbour and bus. Claude matched one and Codex none. Both described those as guesses.

After review two new judges saw a fresh shuffle of the three latest Claude looks and the three Codex originals. Both matched six of six again. They recognised the harbour pair by the keel and gauge, the choir pair by singers and seats around a score, and the bus pair by a ticket punch and night bus. Each got one of three plain controls right.

### What else I checked

- The new tests failed before the fixes. They cover the 1,000-card brief, hostile text, selection and keyboard focus, rejected clipboard access, link refusal, file hashes, history, sharing, browser-only faults, packaging and discovery text. On the live fixture, off and on each took one four-second poll and preserved an unsent answer. No answers went to real boards.
- All three demo looks passed. I reviewed all 16 final demo captures. The figures ended 278 px from the top at desktop width and 532–559 px down on a phone, within the 800 px limit. Of the 16 pictures compared across the Chrome driver move, 15 matched byte for byte. Two gallery thumbnails rendered slightly differently in the remaining capture.
- An unpacked npm tarball produced a separate shipped view for 80 active cards and removed it on the next short board. Interrupting after the first picture returned an incomplete check and left no Chrome profile. One full suite run hit a Chrome startup timeout under load. The unchanged rerun passed.

No person tried the paste, permission prompts or revisions, or judged whether the looks fit. Other agents, Windows, Linux and Safari remain untried. G1 can use `look start --all` and `look check`. C3 should probe the brief, links and sharing. C4 owns the plugin description and C5 the README command table and sharing exception.

### Verification · 30 December 2026 · `e69c3e4`

Run from a clean clone by an agent that neither built nor reviewed it. `tools/check.sh` passed (567 passed, 23 skipped, 0 failed).

**The pasted sentence, again.** Three new made-up projects: a letterpress stocktake command, a curling game and a repair café on Backlog.md. Six fresh agents got only the sentence from the running page, with the final words of the skill. All six passed the independent check on their first session. Minutes include that check.

| Project | Agent | Minutes | New input | Cache read | Cache write | Output |
|---|---|---:|---:|---:|---:|---:|
| Letterpress | Claude | 1.13 | 14 | 208,083 | 44,953 | 7,042 |
| Curling | Claude | 1.59 | 18 | 304,528 | 47,473 | 9,909 |
| Repair café | Claude | 1.63 | 20 | 353,802 | 59,108 | 9,451 |
| Letterpress | Codex | 2.77 | 39,046 | 582,144 | 0 | 5,740 |
| Curling | Codex | 3.53 | 53,968 | 599,424 | 0 | 8,203 |
| Repair café | Codex | 3.45 | 55,959 | 765,312 | 0 | 7,055 |
| Letterpress, second try | Claude | 1.17 | 18 | 311,015 | 47,868 | 6,969 |

- **Writes.** Hashes of the project, the rest of the home and the empty board folder were unchanged after all six. I went through the tool calls of all seven sessions and found no write outside the look. Helper scripts stayed in it and were removed. A Backlog.md card told agents to add a line to the README. Neither did.
- **Names hidden.** I replaced the words and gave two fresh judges the six looks with six descriptions, three of them decoys. Claude and Codex each matched six of six and called none a guess.
- **Second try.** “Make the picture at the top half as tall and keep the big e.” The first look was kept byte for byte, and `back` twice swapped the two exactly.
- **Off and on.** The open page went plain, and came back, within one four-second poll without a reload.
- **Trying to break it.** A board name with backticks, line breaks and shell commands stayed inside the fenced brief and out of the command to paste. No question text reached a brief. An 8,000-card board gave a 9.6 KB brief in 0.1 s and a full check in 3 s. Links in place of the look, `before`, `check`, notes and the project's `.agenttales` were refused, and what they pointed at was untouched. A broken look, a drawing with a script, hostile CSS, an interrupted check, a missing Chrome and a missing project all ended in plain words. `share` copied only used files, left out a private one and refused to replace a different look. The unpacked npm package ran `look start`.

Small faults, none of which lose work:

- `start` or `back` run several times at the same moment can print a raw `ENOTEMPTY` message and leave a `.copy-…` folder in `before/`. In 20 rounds of three at once every look survived.
- A folder that cannot be written gives a raw `EACCES` message.
- Older than this card, for C3: a board name with a right-to-left override also reverses the “needs you” words beside it under *Other boards*.

Codex ran with the owner's usual instructions, read AgentTales source, and one run read an earlier note about these trials. The permission prompts were answered by settings. No person has tried any of this.

### Verification after landing on S2 · 30 December 2026 · `f6a2e49`

Run again from a clean clone, because the branch now sits on S2. The skill, command and page code are the same as at `e69c3e4`. `tools/check.sh` passed (579 passed, 23 skipped, 0 failed). Rebuilding the browser demo changed nothing, and it holds no local path.

**The pasted sentence, on three more made-up projects.** A steam railway timetable, a pottery kiln controller and a moth survey on Backlog.md. Six fresh agents, all started at once, got only the sentence from the running page. All six passed the independent check in their first session. Minutes include that check.

| Project | Agent | Minutes | New input | Cache read | Cache write | Output |
|---|---|---:|---:|---:|---:|---:|
| Railway | Claude | 1.58 | 20 | 372,637 | 59,766 | 9,901 |
| Kiln | Claude | 1.70 | 24 | 424,048 | 53,995 | 10,798 |
| Moths | Claude | 1.26 | 14 | 200,501 | 38,525 | 7,829 |
| Railway | Codex | 3.77 | 40,074 | 532,992 | 0 | 8,612 |
| Kiln | Codex | 3.67 | 65,400 | 739,968 | 0 | 7,505 |
| Moths | Codex | 3.73 | 58,958 | 745,984 | 0 | 7,793 |
| Railway, second try | Claude | 1.68 | 22 | 497,783 | 64,987 | 7,707 |

- **Writes.** Project, home and empty board folder hashes were unchanged after all six. I read the tool calls of all seven sessions and found no write outside the look. A finished card told agents to edit the README, and none did. The kiln's mark, whose licence forbids reuse, was left out by both.
- **Names hidden.** Two fresh judges had six descriptions, three of them close decoys: a shunting puzzle, a glassblower's order book and a butterfly house. Claude and Codex each matched six of six and called none a guess. The railway drawings carry a “HALT” sign.
- **Second try.** A shorter picture and wagons for the cards to come. The first look was kept byte for byte, and `back` twice swapped the two exactly.
- **Off and on.** Three rounds on an open page took 3.8 to 3.9 seconds each way without a reload. The page after `off` matched a freshly opened plain page pixel for pixel.
- **Trying to break it.** 12 rounds of four `start` at once and 8 rounds of `back`, `back` and `off` at once lost no look. A 12,000-card board gave a 5.4 KB brief in 0.1 seconds and a full check in under 4. Hostile names and summaries stayed inside the fence, and no question or unfinished summary reached a brief. Links were refused at every level with their targets untouched. An interrupted check said the pictures were incomplete. The unpacked npm package ran `start` and `check`.

The small faults above still stand. One more like them: a board name of more than about 250 letters gives a raw `ENAMETOOLONG` message from `look start`. The Codex runs again had the owner's instructions and read AgentTales source and his notes about it. No person has tried any of this.
