---
id: S7
title: The same three projects everywhere
release: 0.3
size: L
needs: S2, S6, B5, D2, D3, D4, S5, B7
owns: examples/, site/demo/, tools/build-demo.js, site/_tools/, site/index.html, site/features.html, site/pictures/, src/demo.js, src/commands/demo.js, src/commands/open.js, src/watch.js, web/made-up/, test/demo.test.js, test/names.test.js, test/draw.js, test/looks-help.js, test/looks.test.js, test/looks-page.test.js, test/shipped.test.js, test/import.test.js, test/parts.test.js, test/boards/, menubar/, skills/show-what-shipped/, docs/pictures/, docs/landing-page.md, docs/boards.md, docs/import.md, docs/looks.md, docs/open.md, docs/later.md, README.md, CONTRIBUTING.md, CHANGELOG.md
state: done
---
# S7 · The same three projects everywhere

The owner said yes on 30 December 2026. Ridgeline, Stockwell and Switchover, the three projects on the approved landing page, replace Paper Boats, The Borrowing Shed and Photo Attic as the app's own demo. Otherwise people see one set of projects on the page and another when they try it.

Built on S6, which brings in the showcase, and S2, which makes the browser demo.

## Build

- Give each project one home in `examples/`. The app (`npx agenttales demo`), browser demo and page capture scripts all use it. Dates are days ago.
- First list what each old project showed or tested. Move each check to a new project or plain fixture. Remove the old boards, looks, pictures, sounds and scripts. Add the missing sound, stopped card and second waiting question as work these projects would really have.
- Work offline, write only to scratch, stay live while watched and say plainly that the projects are made up.
- Update the README picture and features page. Search tests, guides, docs, the menu bar and site for old names. Leave finished cards' history alone.

### Added at the owner's request on 30 December 2026

“also include a command to remove the demo projects in the app/instructions”

The demo uses its own temporary folder and settings. A killed demo left about 5 MB behind in a trial. Even Ctrl+C can leave files if a picture is still being copied. Fix that too.

- `agenttales demo --remove` takes away boards, pictures, looks, answers and settings left behind. Identify them by a mark the demo put there. Never touch a person's projects or settings, even a project called Ridgeline. Say what will go first and what went afterwards. Leave a running demo alone and explain how to stop it. Be harmless twice or with nothing there.
- Show the command for copying in the Terminal on startup and on the demo's page. Include it in help, the README, getting started and the landing answer.

## Do not change

Keep the [approved landing page](../docs/landing-page.md), its words, look and pictures. If a picture must change, show both side by side and leave the old one until the owner answers. The only exception is the answer to “What do I need, and how do I remove it?” once the command works. Attach a picture of the answer and update the brief. Keep the projects believable.

## Done when

- The app and browser show the same three projects as the page, seen side by side in light and dark, wide and at 375.
- Every kind of result, every card state, a waiting question and a sound can be met, with a list of where.
- A search test finds no old name or file outside history.
- Every test passes and none was weakened. Record where each old check went.
- Record the packed size and browser demo weight before and after.
- Remove the old demo from *Not true yet* and mark the demo decision yes, 30 December 2026 in the brief.
- A test removes the demo beside real projects, including one of the same name and one changed by hand, leaving every real file unchanged and nothing of the demo behind.
- Check every place that gives the command and attach the new landing answer.

## Notes

### Built and checked on 30 December 2026

Each project lives in `examples/`. The command, browser builder and picture scripts use the same setup, including the age of a question. The demos open with two waiting, six working and twenty finished. The file boards are read-only. In the browser you can try replies without sending anything. The eight moments include Voice directions finishing and a new question about snow reports. Tests cover neither, either and both sharing and snow questions answered.

The approved tour keeps one waiting, six working and nineteen finished. Its capture reads the original 14, 12 and 12 cards and derives choices from the original words. A test checks their contents by digest. Repeating `node site/_tools/take-pictures.js` left all 29 files in `site/pictures/show/` byte for byte as on S6. Only the last FAQ answer changed in the landing HTML. The brief already had a *Demo decision* heading, so the decision and date went there.

### Where to look

| What | Project and card |
|---|---|
| Finished picture | Ridgeline 7, A day out on one charge |
| Film | Ridgeline 6, Following a route |
| Two sounds and a link to code | Ridgeline 15, Sounds for the trail |
| Just words | Switchover 2, Subscriptions |
| Question with three choices | Ridgeline 11, Share where I am |
| Waiting for sign-off with a link | Stockwell 13, Labels for the shelves |
| Being worked on | Ridgeline 4, Satellite pictures |
| Stopped | Switchover 13, Bank transfers |
| To come | Stockwell 4, Use-by dates |
| Planned | Switchover 12, Turn the old API off |

### Where the old checks went

| Before | Now |
|---|---|
| Paper Boats 9, The Borrowing Shed 8 and Photo Attic 6 | Ridgeline 11 now checks three actual choices with one recommendation. Stockwell 13 checks the sign-off and link. Switchover 13 checks the stopped state. |
| Boats 8, pond sounds and the listening question | Ridgeline 15, both trail signals. The tests compare generated samples, fades, endpoints and peak. The question is in `docs/open.md`. |
| Boats and Shed films, all drawings | Seven PNGs, one eight-second film and two WAVs. Every machine checks the file inventory and hashes in `drawn.json`. On the matching platform, Chrome and ffmpeg, the redraw also checks the generated bytes. It passed here. The former JavaScript artwork could be redrawn everywhere. |
| Shed 6 portrait pair, Shed and Attic without groups | An ungrouped board in `test/shipped.test.js` checks tall and landscape results side by side. The PNG helper moved to `test/draw.js`. |
| Boats reaching 13 finished and showing more | The 300-card test presses Show more. The shorter demo no longer needs that button. Ridgeline goes from eight to nine to ten finished. |
| Track, tiles and wall maps, drawings, sheets, labels, colours, type, spacing and print, tag and screen frames | Three plain fixtures in `test/looks-help.js`. Pixel checks run on these and all three new looks, including quiet versions. The deliberately broken tile and fractional edges still use tiles. |
| File board ideas, nesting, duplicates and unsafe names | Ideas have their own file-board fixture. The existing discovery checks still run with the shared setup. |
| Import, GitHub and evidence sample files, board examples and menu checks | Ridgeline and Stockwell supply real image and film formats. Import still uses cards 1–3. Unrelated test names are fictional. The menu checks counts, Ridgeline's film and switching projects. |
| Size, local files, links, dates and instructions | The 5 MB limit, source comparisons and example-only links still apply. Media checks fetch the original PNG as well as any JPEG preview. `test/names.test.js` searches tracked paths and contents, excluding completed card history, and walks an exported tree without Git. |

### Stopping and removing

Ctrl+C used to race a picture copy that could recreate the home after removal. Shutdown now waits for collection. Tested interrupts after 0, 100 and 400 ms and a terminal hangup. A live edit appeared on refresh and survived shutdown. The command prints its location and scope before clearing unchanged marked leftovers. It checks the original directory, its owner and identity, file inventories and the running demo. It leaves unmarked folders, including those from older releases, alone.

In a private temporary directory the tests killed a demo and removed it with its settings, cached evidence and answers. Snapshots of a separate Ridgeline, a hand-edited Switchover, their settings, links, copies and damaged marks stayed identical. Tests also cover an edited project inside the demo, extra files, repeated removal, no demo and a running demo. The locally packed install passed an offline `npx` trial with an isolated home. Removal left the running server responsive. Ctrl+C left no demo.

Confirmed failures on scratch copies with the shutdown wait omitted, a missing-mark attempt, path check removed, a followed directory link, skipped hashes and ignored running state. The tests also caught missing additions or choices, a changed approved word or extra card, the wrong two-answer key, old names in a path, guide and test, a missing FAQ command and a missing demo line. A deliberately broken live check exposed a hanging test child. The test now stops it even on failure.

### Measurements and inspection

| Bytes | Before S7 | After S7 |
|---|---:|---:|
| npm package | 2,273,257 | 1,665,585 |
| Unpacked | 2,603,596 (106 files) | 2,034,849 (99 files) |
| Browser demo | 2,891,176 (70 files) | 2,175,975 (62 files) |
| Examples | 2,301,219 (44 files) | 1,680,217 (24 files) |

Measured with `npm pack --dry-run --json` and sums of file lengths. Browser first loads in bytes were 226,175 for the list, 704,205 for Ridgeline including film, 230,995 for Stockwell and 271,166 for Switchover. All fit the 500 KB and 750 KB limits.

Inspected the list and projects in light and dark at 1280 and 375 in the installed app and browser, plus the sound controls, feature page and removal answer. The four attachments compare the projects with the approved images at their original widths and the old answer with the new one. The command line on the app's pages passed contrast, width, 44 px target and clipboard fallback checks. Closed details could report text boxes over unrelated ink, so the pixel test opens them before measuring with the same thresholds.

The full check went from 577 passing to 591, with the same 23 skips and zero failures. The menu bar build and four extra opt-in demo checks passed separately, including muted playback. No real board received an answer.

Nobody has tried these projects for believability, the instructions as a newcomer or the two signals by ear. The WAVs were checked silently. Windows console shutdown and locked files remain untried. See `docs/open.md`. Getting started is in README *Try it* today. C5 carries the same command into the separate guide.

### Verified on 30 December 2026

Checked `012d29d` from a clean clone. `tools/check.sh`: 614 tests, 591 passed, 23 skipped, none failed. Three of the skipped menu bar checks that need no window were built and passed separately.

- **The same three everywhere.** Looked at the app's list and project pages, the browser demo's project pages and the approved pictures, in light and dark, wide and at 375. The page's pictures and style have no change in Git. `site/index.html` changed in the last answer only.
- **Everything can be met.** Read all 41 cards from a running demo and found every row of *Where to look* true. Opened all seven pictures, eight moments of the film and both sounds. The sounds played muted, and their measured pitch rises for a turn and falls for leaving the route.
- **Offline and contained.** With the network and all writes outside its temporary folder refused by macOS, the demo ran in full.
- **Removal.** A separate Ridgeline, a hand-edited project, their settings and a folder with a copied mark kept every byte and date. A folder and a note added inside a leftover demo were kept. A demo running, frozen or beside a dead one was left alone and kept serving. The packed install, offline, did the same with an empty home.
- **Hostile input.** A 5,000-card board with scripts in its titles and a path to a system file ran nothing, showed no such file and kept its width. A 2,000-character answer with markup stayed text. Folder names with control codes, a pipe in place of a mark and a folder nobody may read were all left alone.
- **The checks can fail.** An old name in a guide, a removal that skips the hash and one that trusts a copied mark each failed their test.
- **Old checks.** Four test names went and each has a replacement that checks at least as much. No limit was loosened.
- **Sizes.** Measured before and after again. Every figure in the table is right.

Small faults that did not hold the card:

1. `src/demo.js`, `withDemo()`: the mark is written after the projects are copied, about 15 to 30 ms after the folder appears. A demo killed or interrupted in that time leaves up to 1.7 MB without a mark, which `--remove` then leaves alone for good. Ctrl+C is not caught until the page is ready, some 15 ms later. Writing the mark first and catching the signals before the folder is made would settle both.
2. Several `demo --remove` at the same moment: in 3 of 12 pairs, and once with four, one stopped with a raw `ENOENT` and exit code 1. It can also say “Kept … because it changed” about a project the other was deleting. Nothing was left behind in any of them.
3. A folder nobody may read inside a leftover demo stops the command with a raw `EACCES` before it reaches later leftovers. It works again once the folder can be read.
4. `--remove` prints a folder's name as it is, control codes included.

Not tried: Windows, the sounds by ear, and a newcomer. [Open questions](../docs/open.md) has them.

### Integration with B7

B7 landed first and shares the looks guide and tests. Kept its invitation and human checks, updated its guide to Ridgeline and rebuilt the demo stylesheet with both the invitation and demo notice. The long-list screenshot test in `test/look-command.test.js` now uses Ridgeline’s offline map for the shipped picture below 30 questions. Its assertions are unchanged.

### Verified again on `main` with B7, 30 December 2026

Checked `9d261ba` from a clean clone. `tools/check.sh`: 638 tests, 615 passed, 23 skipped, none failed. The demo, its removal, the examples and the menu bar are the same as at `012d29d`, so the menu bar was not built again.

- **Joined cleanly.** B7's guide, invitation and open questions are all still there. `node tools/build-demo.js` changed nothing. `node site/_tools/take-pictures.js` made every picture again without a difference, so the approved ones still come from `examples/`.
- **Seen again.** The packed install with the network refused and writes limited to its temporary folder, beside the browser demo and at 1280 and 375. Dark was switched on by hand in the page this time. All 41 cards agree with *Where to look*. Opened the seven pictures, eight moments of the film and both sounds, muted.
- **Removal.** A separate Ridgeline, a hand-edited Switchover, one inside the temporary folder and a copied mark kept every byte and date. Ten kills between 50 ms and 2 s and 40 stops at ten moments left nothing. It also worked in a folder with spaces, quotes, a `$` and an accent, and through a link. The printed command ran as copied.
- **Hostile input.** 12,014 cards with scripts in their titles ran nothing and kept the width at 375. A path to a system file was not copied.
- **The checks can fail.** An old name in a guide, a removal without the hash and one that trusts a copied mark each failed their test.

Sizes with B7, in bytes:

| | `main` before S7 | With S7 |
|---|---:|---:|
| npm package | 2,293,363 | 1,685,030 |
| Unpacked | 2,660,859 (111 files) | 2,092,090 (104 files) |
| Browser demo | 2,893,187 (70 files) | 2,177,986 (62 files) |

Two small things that did not hold the card:

1. Four `demo --remove` at the same moment: three stopped with a raw `ENOENT` and exit code 1, three times out of three. Nothing was left behind. This is fault 2 above, and more frequent than it says.
2. `agenttales --remove` without `demo` ignores the flag and opens the dashboard. It removes nothing, but a wrong guess gets no hint.

Demos from before S7 have no mark, so `--remove` names their folders and leaves them. They can be deleted by hand.
