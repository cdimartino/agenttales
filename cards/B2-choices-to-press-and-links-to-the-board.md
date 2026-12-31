---
id: B2
title: Choices to press, and links to the board
release: 0.2
size: M
needs: F1
owns: src/answers.js, src/choices.js, src/boards/kangentic.js, src/boards/file.js, src/server.js, web/app.js, web/ask/, docs/agents.md, docs/boards.md, skills/show-what-shipped/, test/answers.test.js
state: done
---
# B2 · Choices to press, and links to the board

Often an agent's question has two or three answers. The owner should press one. Some things are not answers, though: signing off a pull request and moving a card belong to the board.

## Build

- When an agent's question lists choices, show each as a button that sends that choice as the answer, with the agent's own recommendation marked. Keep the box for other words. Say in docs/agents.md and the skill how an agent writes choices.
- For a sign-off or a move, show what to do and a link to the pull request or the board. Kangentic has no address for a card or a board (0.75.0), so say in words where to go there. AgentTales never approves, merges or moves anything. See *What it won't become* in docs/plan.md.
- The owner's copy at localhost:4870 is replaced each time a card lands. An open page should notice that the program was updated, load the new version by itself, and keep typed words and the place on the page.
- Kangentic changes. Check the reader and the answers against its real database, read only, and its real tool list. Send only to a stand-in.

## Done when

- Pressing a choice sends exactly those words, once, and the page shows whether they arrived
- A question without clear choices never gets made-up ones
- Restarting on a newer version with a page open and words typed loses nothing, and the next answer sends without a reload by hand
- No button anywhere approves, merges or moves
- All sending in tests goes to a stand-in. `docs/open.md` has the line asking the owner to send one real answer

## Notes

- Only a final, explicit list makes answer buttons. The file board and Kangentic share the same limits. A sign-off or move gives directions and a pull request link when available. Kangentic 0.75.0 has no direct card link.
- A press is tied to the question. The server records it before sending and checks delivery again for pending answers. A failed resume can still leave the words on the card. Sending again in that case would give the next agent two copies.
- A new build is detected from the installed files. A page opened before B2 needs one last reload by hand. Updates after that wait for typing, sending, media and the open dialog. If the draft or the place cannot be saved the page asks for a manual reload.
- Read 15 boards without writing. Counted 390 done, 44 doing, 14 working, 10 waiting, 170 to do and 45 planned. No waiting card had an explicit choices list. All 30 lookups for an absent reference worked. Checked the three calls against the live tool list. Long messages can span rows, so the reader now looks back within one document.
- The full check passed 46 tests with no skips in about 23 seconds on a busy Mac. Chrome kept the selection, draft, box height, details, expanded gallery and filter across a changed build on the same port, within 4 pixels of the original position. A double press and a second tab gave one call. Checked all seven recorded delivery statuses, a dropped reply, and a restart with a fresh key. Scratch copies with an extra board call, a missing key retry or a missing reload guard failed their tests.
- Inspected the made-up board before and after a choice, in light and dark at 375 and 1280 pixels. No person tried it. All answers went to a stand-in. The owner’s real delivery check remains in [open questions](../docs/open.md).

### After the first review

- Five regression tests failed before the fixes. Separate code or bold spans now keep their marks. Chrome sent a choice containing two code spans to the stand-in with both pairs intact. All six short requests and verdicts from review now show directions instead of Yes and No.
- The reader distinguishes labels in an assistant report from changes of speaker in a mixed transcript. It again looks for a request in the last 2,000 characters, so an early example in a long report does not stop the card.
- A change to a shared draft used to look like a failed save. Each tab now keeps its own edits for the session. A second window cleared and replaced the shared draft in Chrome. The first page showed a changed question, loaded a new build, kept its words and sent them once without clearing the other draft.
- The full check passed 51 tests with none skipped. Checked 15 boards and 30 delivery lookups read-only and verified the three tool signatures. Inspected both themes at 375 and 1280 pixels. Nobody tried the changes in person. Real delivery remains open.

### After the second review

- Eight new tests failed before the fixes. A bare reply such as “Yes” now rules out the whole list. Checked five approval columns, seven questions and six named actions from review. The reader uses the board’s column names to spot moves. A direct attempt to send a hidden choice returned 409 and made zero calls to the stand-in.
- An assistant row can contain a tool result with a sample question. The reader now ignores that sample and keeps real questions after a “User” label in a later row of the same report.
- All 59 repository tests passed separately. The full check also ran two scratch probes, with 61 passes and no skips. Read 15 boards and checked 30 delivery lookups without writing. All ten waiting cards had directions and none had choices. Checked the live tool list again.
- Inspected light and dark at 375 and 1280 pixels. Nobody tried the changes in person. All test answers went to a stand-in. The owner’s real answer remains untried.

### After the third review

- All four new tests failed before the fixes. A starting “Yes,” could turn the rest of a sentence into a button. The reader now rejects that whole list, keeps options such as “No extra charge”, and gives directions for pull request mentions and actions such as finishing a card or putting work on main.
- Stopped the command while the stand-in was handling a 483-character answer, then started a newer build on the same port. Retrying made no second board call in either case. With no delivery record, Chrome kept all 483 characters in the box and the saved draft. With delivery recorded, the receipt confirmed arrival without also claiming those words were unsent.
- The full check passed 65 tests including two scratch probes, with no skips. Checked 16 boards and 32 delivery lookups read-only, plus the three live tool signatures. All ten waiting cards showed directions. Inspected both themes at 375 and 1280 pixels, including uncertain delivery. Nobody tried it in person. Only a stand-in received answers.

### Verification

- Checked 00c8277 from a clean clone. `tools/check.sh` passed 63 tests with no skips in 28 seconds. Separate probes ran the real command against a made-up Kangentic board and a stand-in, in headless Chrome.
- Nine awkward choices (HTML, emoji, Hebrew, a tab, double spaces) each arrived exactly, once, after three quick clicks. Twenty-five presses at once made one call. Pressing in a second tab or reloading in mid-send made no second call. The page told the truth for delivered, queued, held, dropped, unknown and not sent. The same question asked again later could be answered again.
- Fifteen unclear lists gave no buttons. The page has no control that approves, merges or moves. Eleven forged requests sent nothing.
- Stopped and started real processes on one port through five updates, two of them back to an older build. Three boxes kept every character, including words typed while it was down. The place moved 0 pixels, focus and selection came back, and no reload came during 8 seconds of typing. A choice and typed words then sent without a reload. A page left open from before B2 also kept its words and sent them once.
- A replacement started while the old process was still sending. The press went once and its receipt settled.
- A board with 5,000 more cards and 302 questions drew in under a second. Hostile titles, choices and links ran nothing and didn't widen the page at 375 pixels.
- Read 16 real boards, counts only: 671 cards, 10 waiting, all with directions, none with choices. No real board holds a message from AgentTales. The live tool list still takes the three calls as they are made.
- Looked at the page before and after a press in both themes at 375 and 1280 pixels. No person tried it.
- Small things left:
  - A long typed answer that is held and later dropped by the board leaves the box empty, and the page shows only its first 200 characters. The rest is in `answers.json`.
  - “LGTM”, “Yes go ahead”, “Mark as complete”, “Deploy it”, “Publish it” and “Release it” still become buttons if an agent lists them and nothing else names a board action. They only send those words to the agent.
  - Removing the recommendation mark is slow on tens of thousands of spaces in one line (1.1 seconds for 30,000). The longest real row is 2,434 characters, and seven rows of 3,500 spaces took 3 ms.
