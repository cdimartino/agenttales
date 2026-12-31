---
id: D2
title: Beads
release: 0.4
size: M
needs: D1
owns: src/boards/beads.js, test/boards/beads.test.js
state: done
---
# D2 · Beads

The biggest audience of the agent task tools we looked at.

## Build

- Look up how Beads stores its work today and what it promises to keep. Prefer its own command with JSON output over its files.
- Show its issues, their states and epics, what blocks what, and what waits for a person, in the usual shape. Answers only if Beads has a proper place for them.

## Done when

- A real Beads project made in scratch shows correctly and live. If Beads would have to be installed for the whole Mac, use a copy in scratch
- It passes the shared tests, and is still fast with 5,000 issues
- The versions tried are in the notes

## Notes

### What appears

Beads keeps issues in [Dolt](https://github.com/gastownhall/beads/blob/v1.5.0/README.md). JSONL can be an old export. We ask an installed copy of Beads for its [documented JSON](https://github.com/gastownhall/beads/blob/v1.5.0/docs/reference/json-schema.md) with `bd --readonly list --all --include-gates --include-infra --limit 0 --json`. We accept the versioned envelope and plain lists, and ask for custom statuses when needed.

- Epics and molecules count as cards and group their descendants. The page omits pinned items and shows up to three blockers by name in the title, then a count. A live heartbeat and unexpired lease mark an agent at work.
- Each human sign-off has its own card. It names preparation that can finish first, asks when needed and stays among the finished cards after resolution. Two gates can ask together. The blocked issue says “after your sign-off” once. A formula gate without an await type appears as ordinary work, even though `bd ready` never offers it. On 1.3.4 an agent can need to close this step after a human signs off. Timers, checks and other automatic gates appear as blockers.
- Beads stores ordinary `--no-history` issues alongside [temporary workflows](https://github.com/gastownhall/beads/blob/v1.5.0/docs/workflows/wisps.md) called wisps. Both count while present, so totals can fall when Beads clears wisps. Routine temporary heartbeats and pings stay off the page unless they carry a human question or sign-off.
- If the reader cannot establish what can finish first, it asks. A shared limit of five million search steps bounds the cost. Very tangled boards can ask early. In the 5,000-item alternating chain the limit left 1,937 questions showing.
- Messages, agent records and roles appear as cards only with the `human` label. Their titles still identify blockers. Issues of types the project adds to `types.infra` appear as work. The list leaves out template molecules.
- A human label can ask a question. Being blocked alone cannot. On Beads 1.3 and later a reply to a question uses `bd human respond` and closes it. A message on a gate, sign-off or epic only comments. Settle a gate in Beads. Feedback becomes deferred work. The reader checks the version and current question first, then looks for the receipt even if the command failed.

### Limits and lessons from review

- Project settings can override embedded mode. We pin every command to IPv4 loopback, block Git transports and request no hooks, automatic exports, pushes, backups or usage reporting. Use a trusted installation outside the project and a matching database version. Only embedded and local server projects work. AgentTales never starts Dolt or migrates a project.
- Reads can change Dolt file times. The trial compares file contents. Journal sizes, manifests and the server port file hint at changes. Failed reads and unknown layouts retry after 15 seconds. Other projects refresh after five minutes even if no hint changes. The page uses the last result while a read runs.
- A `waits-for` edge follows direct children, even under a parked parent. A pinned issue releases work. A custom done category can still block it. Ordinary outside blockers pass down the family. A deferral alone holds direct children on 1.5.0.
- An epic can wait for its own children. Requiring them to finish before asking for a gate they need stopped the whole family. Sharing one question between two gates could hide both or confuse their replies. A last formula gate has no following issue to carry its question. These cases led to separate cards with stable issue IDs.

### Checks on 30 December 2026

All projects, homes and binaries were in scratch on macOS arm64 with Node 26.15.0. Repeat the opt-in trials with `AGENTTALES_TRY_BEADS=/absolute/path/to/bd node --test test/boards/beads.test.js`. The shared tests use a stand-in.

- Beads 1.0.4, 1.3.4, 1.4.2 and 1.5.0 passed the live list, counts, human questions and two-gate checks. Launch became ready after both gates resolved. On the three newer versions both real formulas finished, a question closed with its reply, a gate comment left it open and feedback stayed deferred. The earlier local server trial used Dolt 2.9.1 with Beads 1.5.0 and recovered after a restart.
- Each newer version played 20 generated families against `bd ready` in 26–50 seconds. Extra runs used 1.5.0 seeds 1 and 8 (90 families), 1.4.2 seed 3 (40) and 1.3.4 seed 9 (30). No gates went missing or stayed silent when resolving them would release work. The extra runs had 0, 6 and 3 readiness differences respectively. Older versions can let children of deferred parents start. On 1.3.4 a parent can hold the child it waits for. On 1.0.4 outside blockers only passed down one level. The page follows 1.5.0.
- The ordinary test played 300 families. Another 15 seeds with 300 each passed in scratch. Removing each of the six sign-off rules in turn broke a test.
- Muted Chrome kept the page open in light and dark at 375 and 1280 pixels. The last formula sign-off appeared 7.2–7.8 seconds after closing preparation. Resolving it moved it to finished. No console errors or sideways overflow in these examples.
- On 1.5.0 with 5,000 imported issues including 500 human gates, one-minute load 22, first discovery took 336 ms. Three paired runs took 322–337 ms for the command, 8.3–14.4 ms for conversion, 0.33–0.41 ms for the change check and 6.9–9.8 ms for a cached read. Shared limits are 300 ms for the change check and 3 seconds for a read.
- At 5,000 items conversion took 40 ms for 500 formulas, 247 ms for alternating gates and work, 826 ms for 2,500 gates on one issue and 785 ms for 2,500 gates on a large epic.
- Nobody tried this with a live agent or tested whether a person could follow the instructions unaided. The [open question](../docs/open.md) is whether an agent resumes after a reply. Windows was not tried.

### Integration

Rebased onto `main` at `52a6952`, keeping every row in `docs/open.md` and `docs/plan.md` and recording why sign-offs may ask early.
The only failing check caught a missing Beads section in `docs/privacy.md`. Added it and documented the requirement in `docs/boards.md`. The full check passed with 464 tests passing and 22 skipped.
After the rebase all 57 Beads tests passed on both 1.3.4 and 1.5.0. On 1.5.0, `add` and `status` matched All boards. At both widths and in both themes, Chrome showed setup instructions on an empty page, kept the project name and explained a missing `bd`, and showed a resolved gate within 7.6 seconds. At load 118, three more runs with 5,000 issues took 8.7–15.2 ms per cached read and 0.35–0.42 ms per change check.

### Review follow-up on 30 December 2026

- On newer versions even `--all` missed a permanent blocker stored alongside wisps and showed its ID in place of its title. Beads 1.0.4 already lists these issues. Its `bd ready` offered the blocked task, so the page follows the dependency recorded in the list.
- Scratch trials on 1.0.4, 1.3.4, 1.4.2 and 1.5.0 showed the named blocker and the temporary question from `bd human list`. On the three newer versions the page also showed the wisp sign-off from `bd gate list`, a reply closed the question and resolving the gate updated the card. On 1.0.4 the wisp command created only the root. No person tested the directions or reply wording.
- On 1.5.0, muted Chrome showed both requests in light and dark at 375 and 1280 pixels. Resolving the sign-off moved it to finished in 6.6–7.4 seconds and left the question open. With 5,000 issues including 500 gates at load 27, three runs took 370–790 ms for the wider command, 8.0–13.4 ms for conversion, 0.29–0.39 ms for the change check and 6.1–8.8 ms for a cached read.

### Questions in messages

- Asking for wisps alone missed messages that [`bd human list`](https://github.com/gastownhall/beads/blob/v1.5.0/cmd/bd/human.go) showed. All four versions accept `--include-infra`, which also covers wisps. One command now works across versions.
- On 1.0.4, 1.3.4, 1.4.2 and 1.5.0 the scratch board matched both questions in `bd human list`, named the message blocking the next task and hid routine messages. On the three newer versions the page also showed a project-defined type and a reply closed the message and released the task.
- On 1.5.0, muted Chrome showed the reply taking effect in 7.0–7.6 seconds in light and dark at 375 and 1280 pixels. No person tried the wording or checked whether a live agent resumed.
- With 5,000 real issues including 500 human gates at one-minute loads of 21 and 24, first discovery took 0.77 and 2.41 seconds. Six paired runs took 360–668 ms for the command, 7.8–21.7 ms for conversion, 0.32–0.82 ms for the change check and 5.8–19.0 ms for a cached read.

### Verification on 30 December 2026

Checked `2799900` from a clean clone with new projects and scripts. Nobody but an agent tried it.

- `tools/check.sh` passed with 467 tests and 23 skipped. A scratch merge with `main` at `15f241c` passed with 472. All five real trials passed on 1.3.4, 1.4.2 and 1.5.0, and the two that apply passed on 1.0.4. The four downloads matched their published checksums.
- **Correct and live.** Started with the real command on 1.5.0, 1.3.4 and 1.0.4, a project with two epics matched `bd ready`, `bd human list` and `bd gate list`. A new issue reached the open page in 6.4–6.7 seconds. On 1.5.0 and 1.3.4 an answer pressed there took 1.2 and 4.0 seconds, and a resolved gate 7.2 and 8.0. On 1.0.4 an answer was refused with the reason and the issue stayed open. A local Dolt server worked, said how to start it after a stop, and recovered in 5 seconds.
- **Twice at once.** Two tabs pressed different answers together. One reached Beads and the other tab showed which. One press sent three times made one comment. A question answered in Beads just before was refused.
- **Stopped half way.** AgentTales was killed while sending. Beads had one comment. After a restart the page said it was unsure, then found the reply by its reference.
- **Hostile project.** Markup, shell words, a `javascript:` link and a title of `--readonly` stayed plain text. A `bd`, hooks and a Dolt remote inside the project never ran or connected, with automatic push, export and backup switched on. Reading changed no file. A remote host, redirect, broken settings and a stopped server each gave a clear message, and the board came back in about 4 seconds.
- **Speed at load 16.** With 5,000 issues first discovery took 341 ms, the command 325–329 ms, conversion 9.9–14.0 ms, the change check 0.32–0.38 ms and a cached read 8.3–13.7 ms. With 20,000 issues discovery took 1.1 seconds and a read 35–43 ms. The page drew in 0.3 and 0.6 seconds. While an agent wrote without pause, no write failed, the slowest page request took 14 and 58 ms, and the page caught up within 9 seconds.
- **Found, not from this card.** A title of 400 letters without a space makes the project page scroll sideways. `main` does the same with a Task Master board. The rule that wraps long words doesn't cover *To come* in `web/next/`.
