# How cards deliver themselves

The work runs on a [Kangentic][kangentic] board, from first card to last, without anybody driving it. This page holds for every agent in every column. The board's own messages are short and point here.

## The flow

| Column | Who | Does | Ends with one of |
|---|---|---|---|
| **Planning** | Claude Opus | Reads, decides, writes the plan. Nobody signs it off | `Verdict: Planned` |
| **Executing** | Codex, 6.3 Astra | Builds it, with tests and notes, in commits | `Verdict: Ready for review`, `Verdict: Replan` |
| **Code Review** | Claude Opus, fresh | Reads the change against the card. Did not write it | `Verdict: Approved`, `Verdict: Changes requested` |
| **Verification** | Codex, 6.3 Astra, fresh | Runs it, looks at it, tries to break it | `Verdict: Verified`, `Verdict: Failed` |
| **Merge** | Codex, 6.3 Astra, one at a time | Lands it on `main` | `Verdict: Merged`, `Verdict: Reverify`, `Verdict: Changes requested` |

The verdict is the last line of the reply, alone and exactly as written here. The board moves the card by that line and by nothing else. Do not move cards yourself.

A card starts by itself when everything it waits for is in Done. One workflow holds them all: *AgentTales · Plan to public*.

**Rounds.** A card can come back from review four times and from verification three times. After that it goes to Planning, to be thought about again rather than tried again. If that does not settle it, it stops and the owner is told.

## What stops for the owner

The owner is Chris. Only these stop. End the turn with `Needs owner: <one question, your recommendation, and what it costs to wait>`.

1. Spending money, or agreeing to a licence, contract or terms.
2. Signing in, making an account, or a password.
3. Publishing or sending anything off this Mac. Looking things up is fine.
4. Installing or updating software for the whole Mac. A copy in this worktree's `build/scratch/` is fine if its licence allows it.
5. Something only a person or a machine we do not have can do, **when the card cannot be finished honestly without it**.
6. Changing or deleting anything outside this repository's folders.
7. A choice that would change what AgentTales *is*, where the [plan](plan.md) gives no lead.

Do everything else on the card first, so that the answer is the only thing missing. Ask once, about one thing.

## What you settle yourself

Everything else: matters of taste, names, structure, which of three looks, whether the plan is good. Where the [plan](plan.md) is silent, choose what best serves somebody who owns the work and can't read the code, and of two equals the one that is easier to undo. Write choices the owner may want to overturn in the plan's *Decisions* table.

AgentTales is a reporter and not a board. [What it won't become](plan.md#what-it-wont-become) wins over any idea that would have it move, assign, approve or start work.

## The owner's real work

His boards, answers and pictures are on this Mac. They are the best test there is, and they are private.

- **Only read them.** Never send an answer, move a card or change a setting on any board except your own card's attachments. All sending in tests goes to a stand-in.
- **Use scratch homes.** Set `AGENTTALES_HOME` to a folder in `build/scratch/`. Leave `~/.agenttales` alone, except where a card says to add something there.
- **This repository will be public.** Never commit a real project's name, card title, words or picture, not even in a test or a note. Use the made-up demo. Counts are fine.
- Don't stop or change the dashboards at localhost ports 4747, 4750, 4751 and 8844. Use other ports, and let the system pick one in tests.
- Port 4870 is the owner's running AgentTales. It replaces itself with whatever lands on `main`, if the tests pass and it starts. Leave it and port 4879 alone. So `main` must always work, with the data an older version left in `~/.agenttales`.

## Honesty about people

- Do the nearest honest check: a fresh agent, a measurement, a picture looked at closely.
- Never write that somebody tried something when nobody did.
- Add a line to [open.md](open.md): the card, the question, and how to try it. The card may then finish.
- If the check you *can* make says no, the answer is no.

## Gates

G1 and G2 run themselves. They skip Code Review, since there is little code to read.

- **Planning** says what evidence is missing and what can give it.
- **Executing** gathers it, mends small things found on the way, and writes the findings in `docs/gates/`. A gate may change any file it needs to pass.
- **Verification** judges, line by line, against *Passes when*. It says what was not tried with people.
- **A fail** goes back with findings. If what is missing is bigger than a mend, write a new card in `cards/`, add it with `kangentic_add_workflow_task`, link it so that the gate's followers wait for it, and pass the gate only for what stands.

L1 is the owner's. It stops for him before anything is public.

## Git

- Each card has its own worktree and branch, cut from `main` after what it waits for has landed.
- Commit in small steps that each pass. Say what and why.
- The last commit before review sets `state: done` in the card's file and adds its notes: what you did, what surprised you, what was not tried.
- Push to GitHub from the reviewed release copy so the private history and the owner's approvals never leave this Mac. `tools/land.sh` lands a branch on the local `main`. Only the Merge column runs it. It writes the main folder's `.git` and runs `tools/check.sh`, so ask for leave to run it outside the sandbox the first time.
- Never commit `kangentic.json` or anything in `.kangentic/`. The app writes those.
- Plans and reviews live in `.kangentic/plans/` of the worktree and go with it. Anything worth keeping goes in the card's notes.

## Size

A card stays one card, even an L. Plan it as steps, each committed and checked.

New work found on the way: if a later card needs it, do the smallest version now. If not, add a line to [later.md](later.md). Only gates add cards.

If the card is already true on `main`, and you have checked every line there, end with `No changes needed: <why>` in place of a verdict.

## Working with nobody watching

- A command that asks for leave waits two minutes, and is then refused. Take the refusal as an answer: find a way that does not need it, and never the same thing in disguise.
- Keep large scratch work in this worktree's `build/scratch/`. Git ignores it, and the board removes it with the worktree.
- Clone into scratch. A linked worktree leaves a record in the shared repository.
- Never start something that waits for a key, a password or a window. Stop what you started, by its process id, and nothing else.
- **Ask for leave before the first run** of `tools/check.sh`, `node --test` (the whole suite or any file that opens a page) and `node tools/look.js`. Run them outside the sandbox. Trying inside first can crash Chrome on a Mac. This includes the check after rebasing by hand, before running `tools/land.sh` again.
- If leave is refused, don't start Chrome another way. Finish what you can without it and end with `Needs owner:`. Nothing lands without the page tests.
- Use muted headless Chrome outside the sandbox. In scratch scripts use `chrome()` from `tools/look.js`. Never start Chrome by its path. If something needs a window, put it on the second display, silent and not in front.
- This Mac has other work on it, some of it heavy. Judge speed by comparing pairs taken together, and note the load.

[kangentic]: https://www.kangentic.com
