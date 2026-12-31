---
id: B3
title: Bring in work already chosen by hand
release: 0.2
size: M
needs: F1
owns: src/import.js, src/commands/import.js, docs/import.md, test/import.test.js
state: done
---
# B3 · Bring in work already chosen by hand

Of the original 438 entries in the older dashboards, 207 were chosen by hand and 231 were automatic. Keep the hand-picked work and use it to measure the automatic picks.

## Build

- `agenttales import <folder>` reads a folder of `<project>.json` files with their pictures, matches projects and cards, and copies them into `~/.agenttales`. The format is in the old dashboard's README on the owner's Mac. Write it down in docs/import.md for anybody.
- First say what would happen: matched, unmatched, already there. `--yes` does it. Doing it twice changes nothing. What was saved with `agenttales shipped` later wins.
- Try it on the owner's real folder with `AGENTTALES_HOME` set to scratch. Never write to the real `~/.agenttales`.

## Done when

- All 438 pieces arrive in scratch, or each that doesn't is named with the reason
- Files that point outside the folder, links, huge files and wrong types are refused
- Nothing from the owner's real projects, not even a title, is in a commit, a test or a note

## Notes

- Added a read-only preview, explicit project matches with `--as`, copying with `--yes` and a [tested folder example](../docs/import.md). A save with `agenttales shipped` wins in either order.
- The folder grew by two automatic entries while the card was in progress. The snapshot held 440 entries in 12 files. One needed `--as`. In both a settings-only home and a copy of the used home, 207 choices arrived and the report listed all 233 automatic entries by card number with the reason.
- An independent check matched all 80 descriptions and all captions, then compared 366 files byte for byte (139,889,540 bytes). Five SVGs were refused because they can carry scripts. Their cards kept the words. No board links were missing. Neither preview nor a second import changed any file or timestamp. The live folder was previewed only. The real home had zero import markers.
- On this Mac with one-minute load around 253, the mapped previews took 2.47 and 2.36 seconds. Copying took 3.40 and 3.17 seconds respectively, with peak memory of 206 and 181 MB. These are single runs.
- Each of 13 deliberately broken checks failed its test in a disposable copy, including link, size, type, changed file and repeat import checks. Looked at four projects and the demo in muted Chrome at 375 and 1080 pixels in light and dark. No browser errors or sideways scrolling.
- Checked added lines, filenames and commit messages against project names, board titles and five-word excerpts. Only the two public product names matched.
- B6 should measure the 207 entries marked `import`, including 26 deliberate empty choices. Use another home for automatic picks because saved entries stop collection. An automatic search already in flight can overwrite a save. Import checks again and retries once. A search finishing after that can still win. Recheck before saving in the collector when working on B6.
- C3 should check this new file input. Later work could handle SVG safely and remove unused copies left after replacements.
- Nobody tried the guide or imported into the real home. Ask a new reader to make the example folder, and the owner to check the preview, map the unmatched file and look for familiar choices after importing.

### After review

- A filename in a different writing system could match the wrong project because both names collapsed to the same URL slug. Import now compares Unicode letters, marks and numbers, rejects empty matches and gives exact card IDs priority. An incomplete reimport keeps the previous illustrated choice. Write errors get separate lines.
- Six new regression tests also cover ambiguous card IDs and a file swapped between inspection and opening. Each caught the fault in the original code or a disposable copy. A scratch check of [open questions](../docs/open.md) went from zero to two B3 trials. Neither has been tried with people.
- Repeated both scratch trials on a fresh 440-entry snapshot. All 207 choices, 80 descriptions and 366 files checked out again. Both repeat runs left bytes and timestamps unchanged. At a one-minute load of 82–86, copying took 1.31 and 1.29 seconds, peaking at 185 and 183 MB. Checked the demo and four projects again at both widths and in both themes.

### Verification

- In a clean clone of `093755c`, `tools/check.sh` passed with 46 tests. A fresh snapshot of the real folder held 441 entries in 12 files. With the owner's settings copied to a scratch home and one `--as`, all 207 hand-picked entries arrived. A new script matched 80 descriptions, 366 captions in order and 366 files byte for byte. All 234 automatic entries and the five SVGs were named with a reason. The preview and a second `--yes` changed no file or timestamp, and neither the source nor the real home changed.
- The page opened all 377 pictures, films and sounds in that home, the 366 imported ones among them. HTML in titles, words and captions stayed plain text.
- A hostile folder tried paths outside it, links, a linked folder, named pipes, an unreadable file, files over each limit, false types, very deep JSON and `__proto__` as a card. Each bad file was refused and named. Nothing hung or was written outside the home.
- An import of 600 cards was killed at four points. No saved card was incomplete, and running it again finished the rest. An import of 3,000 cards with pictures took 22 seconds at a load of about 120, and repeating it 0.4 seconds.
- For B6: `save` in `src/shipped.js` has no lock between processes. Eight `agenttales shipped` commands at once lost 39 of 80 saves without saying so, with no import involved. In a made-up import, 5 of 80 made during it were lost the same way. With the real folder it was 0 of 64. Two imports at once lost entries in 5 of 10 runs. Each time at least one said which, and running it again brought them in.
- For C3: a number as `finishedAt` in `agenttales.json` makes the project's page answer 500 and say AgentTales isn't running. This happens without an import. Captions also keep characters that reverse the direction of text.
- Private words: no project name, title or run of four words from the real boards or folder was added that `main` didn't already have, apart from one everyday phrase in these notes.
