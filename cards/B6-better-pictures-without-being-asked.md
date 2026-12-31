---
id: B6
title: Better pictures without being asked
release: 0.3
size: L
needs: B3
owns: src/shipped.js, src/small.js, tools/measure-pictures.js, web/shipped/, test/shipped.test.js
state: done
---
# B6 · Better pictures without being asked

When no agent saved anything, AgentTales picks pictures by itself. On the owner's boards it found some for 126 of 388 finished cards, took 35 seconds, and made 300 MB of copies.

## Build

- `tools/measure-pictures.js` compares the automatic picks with the hand-chosen pieces from B3, in scratch, and prints how many are right, wrong and missed. Measure first.
- Then make fewer wrong picks. A wrong picture is worse than none. Use where the file came from, when it changed, its size and its likeness to others. No model.
- Say while it's still looking. Make small copies for the page and fetch the full one from where it is, if it's still there, or keep it under a limit.
- Outside `owns`, and nothing more: the sentence about copies in `SECURITY.md`, a row in the *Decisions* table of `docs/plan.md`, and lines in `docs/later.md` and `docs/open.md`.

## Done when

- The measure's before and after are in the notes, with fewer wrong picks and no fewer right ones
- The first look at the same boards makes less than 100 MB, and the page says how far it has got
- Pages with 300 finished cards open in under a second and scroll smoothly

## Notes

Automatic picks now consider attachments and local Git objects together. Shared work goes to the first finished card. Recent, distinct views come first. A board’s explicit list keeps its order, even without captions. A worker makes small JPEGs from PNGs. The gallery shows progress and keeps keyboard focus as pictures arrive. Saves share a lock, and a choice made during the search wins.

### Against earlier choices

Ran `node tools/measure-pictures.js build/scratch/hand` alongside the same command with `--from build/scratch/before` (the original collector at 992b42e). Both used fresh homes, the same read-only boards and the same B3 choices. Of 207 imported cards, 50 belonged to a board supplying its own titled gallery. That left 157 cards with 293 pieces, including 43 cards left empty. Chrome read every piece. The closest pair counts first and each piece counts only once.

| Match limit | Right before → after | Wrong before → after | Missed before → after | Wrong on empty before → after |
|---|---:|---:|---:|---:|
| 6 | 175 → 181 | 372 → 220 | 118 → 112 | 75 → 12 |
| 8 | 178 → 188 | 369 → 213 | 115 → 105 | 75 → 12 |
| 10 | 180 → 192 | 367 → 209 | 113 → 101 | 75 → 12 |
| 12 | 186 → 198 | 361 → 203 | 107 → 95 | 75 → 12 |

At 8, three projects each lost one match. Wrong means absent from the earlier choices. In 15 opened cards with no match I saw alternate views, phone shots and general screens that gave little evidence of the change. Nobody has judged how useful those picks are.

### Space, time and upgrades

- Across all 447 finished cards the first look kept **73.28 MB**, down from 350.26 MB. Cards with media fell from 160 to 142. The search took **27.33 s**, up from 19.82 s (one-minute load about 18 and 12 respectively). The old Git filter could download files, so the measure supplied a local-only reader. The new search skips filters, reads file headers first and decodes contenders in one worker.
- On a copy of the existing home, all 133 old automatic entries were revisited in 28.7 s. Stored media and indexes went from 343.34 to 78.73 MB. The other 310 entries and their file hashes stayed identical. A second trial preserved all 207 imported entries and their file hashes. Eight concurrent programs kept all 80 saves, up from 22 in the failing run.
- Checked three projects and the demo at 375 and 1,280 pixels in light and dark. The count advanced and disappeared. The focused card kept focus. No console errors or horizontal overflow.
- With 300 made-up finished cards, three headless Chrome runs opened in **112, 97 and 91 ms** and transferred 0.73 MB of resources each. No original was requested. After Show more each run reached the end in 182 measured frame intervals, with 95% within **16.8 ms**. Speed was already good with originals (90–95 ms, 16.7 ms p95, 2.24 MB). These are scheduling intervals. Nobody tried scrolling on a real screen.

C1 should check LFS paths, modification times and Windows locking. C3 should review the lock, PNG reader and original-file checks, including links in parent directories. G1 should expect a one-time search on upgrade. S2 should include `small` in a static gallery and omit `looking`.

### After the first review

- A picture could survive in the Git log after the card removed it. The collector now checks the path, file type and contents at the end of the range. A test covers deletion, renaming and removal in a merge. Another goes through the file board with uncaptioned, shared and mixed lists, including an older entry being refreshed. It keeps the first six in order.
- Git-only media over 2 MB that cannot be reduced no longer use a place. A commit range with no pictures no longer costs a missing attachment its last copy. A missing lock at release no longer reports a completed save as failed.
- Removing the focus or sorting line had left both tests green. They now fail separately when those lines are removed. The tests check the actual second button after a redraw and which card was saved before a broken one. Disabling either PNG row filter or the pixel limit also failed its test.
- Repeated the paired run on 447 finished cards. The table above and disk sizes were unchanged. The original took 27.53 seconds and the revision 36.85 seconds at loads of 47 and 51. The 300-card page opened in 95–159 ms, with 0.73 MB of resources, no original requests and a p95 frame interval of 16.7 ms. Checked the shared picture in the demo at both widths in light and dark. The human checks in [open.md](../docs/open.md) remain open.

### Verification

- In a clean clone of `7568144`, `tools/check.sh` passed: 194 tests, 193 passed and 1 skipped. The demo's 16 pictures, both widths in light and dark, were opened and looked right.
- The measure was run for both versions side by side. Every figure in the table came out the same at all four limits, and so did the disk sizes: 350.26 MB before, 73.28 MB after. The searches took 39.9 and 71.5 seconds at a load of about 140.
- The real program looked at the same 447 finished cards from an empty home, with a second program on the same home that was killed twice on the way. It finished in 93 seconds with 142 cards showing something, 73.28 MB and no lock or half-written file left behind. The count moved in every project. All 772 addresses answered and all 137 gallery pictures drew in Chrome.
- 300 made-up cards, each with its own picture (288 MB in all), were searched from nothing in 69 seconds while the page counted up. The finished page opened in 87 to 125 ms with 0.8 MB, against 11.5 MB on `main`. After Show more, 95 in 100 frames came within 16.8 ms at both widths. In two of the four runs one frame took longer, 117 and 350 ms. A board of 3,000 cards opened in about 0.3 seconds, with one pause of up to 0.7 seconds after Show more.
- An upgrade of a throwaway copy of the existing home went from 343.57 to 78.97 MB. It revisited 134 old automatic entries, and 17 of them now show no picture. The other 310 kept their entries and files. None was lost and no address was broken.
- Tried links, folders, empty and cut files, HTML in titles and file names, `__proto__` as a card, odd names in Git, hostile revisions, Git filters and settings that run programs, and half an index. Nothing ran, left the store or changed the project. An original that was changed, replaced by a link or removed stopped being served, and the smaller view stayed.
- Not mended: a file that is not a picture but is called `.png` is still shown, as a broken picture. So is a PNG that claims an impossible size. `main` does the same, and there were none on the real boards.
- 48 of the 398 automatic pictures were looked at on one sheet of thumbnails, and nearly all were views of the projects. A few were sheets of many small screens that say little. Whether they suit their cards is still for a person to judge.
