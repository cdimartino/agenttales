---
id: B1
title: A page that looks like its project
release: 0.2
size: L
needs: F1, D1, C1
owns: src/looks.js, src/looks/, src/watch.js, src/server.js, src/words.js, web/looks/, web/map/, web/ask/ask.css, web/shipped/shipped.css, docs/looks.md, SECURITY.md, test/looks.test.js, test/looks-help.js, test/looks-page.test.js, test/looks-ink.test.js
state: done
---
# B1 · A page that looks like its project

The owner wants every page made for what its board is about, as his own dashboards are. A colour and a picture are not enough. This card builds what a look can change. B7 is how one gets made.

Read the owner's own pages for how far a look should reach, and change nothing there.

## Build

- A look is a folder of plain files in `~/.agenttales/looks/<project>/`. A project may also carry one of its own. The owner's wins. An open page takes in a changed look by itself.
- It can set: colours for light and dark, type from fonts kept in the folder, a picture or drawing across the top, the shape and layout of the map of cards (cells, tiles, a wall, a rack, a comb, a track), how a card looks in each state, how finished pieces are framed, small drawings, gentle movement, and the names of the sections ("Fresh paint" for "What was shipped"). It can also give the project's name, a line about it and its links.
- It needs room for real character, so a style sheet is allowed, but no script, and nothing loaded from anywhere else. An agent may have written it, or a project may have brought it, so a look can never hide, move, imitate or change the words of a question, an answer box or its button, reach another project's page, or make the page unusable. Decide how to hold it to that, and write it in SECURITY.md's terms for C3 to attack.
- A sheet paints and the page lays out. It can set colours, backgrounds, corners and short shadows on named places. Size, spacing, tilt, movement and card colours are settings, drawn by the page. Five reviews kept finding ways for a freer sheet to hide or move something. See Notes.
- Whatever the look asks for, text stays readable (WCAG AA), 375 wide works, a keyboard works, and movement stops for people who ask for less.
- Without a look, a project gets a quiet, steady one of its own from its name, so no two neighbours are the same. The page then says, once and out of the way, how to have one made.
- *All boards* gives each project a touch of its own look.
- Outside `owns`, and nothing more: a new `.agenttales/look/` folder in each project of `examples/`.
- Words from boards, looks and agents keep every letter and accent their language needs, and never cover anybody else’s.

## Done when

- Each demo project has a look that nobody would mistake for another's, in light and dark, wide and narrow
- Three of the owner's old looks, rebuilt as looks here in scratch, come close to the originals. Say what a look still can't do
- A test measures contrast in every look that comes with AgentTales: words against what is behind them, and each card state against its section and the other states, in light and dark. The owner's own page once drew yellow cells on yellow. Any unreadable colours are mended or refused with a plain message
- A broken look, a hostile one and a huge one each leave a page that works, with the question and its answer box untouched. Tests prove it
- docs/looks.md says everything a look can change, with a small one to start from

## Notes

The owner's folder wins over the project's. Edits reach the open page
without losing an answer in progress. Six maps, five states, local type
and art, frames, section names and gentle movement are settings. All boards
shows a sample. Without a look the project keeps its own colours, pattern
and one quiet invitation. See the [guide and starter](../docs/looks.md).

Five reviews found ways for layout rules to move a question, squeeze words
or cover a picture. Sheets now paint named places only. The page controls
layout and checks boxes in document coordinates. Chrome can keep everything
still on screen while the question moves down the page. With the scroll
offset omitted, the test missed a 100px shift after a board update and
resize. Allowing padding moved boxes, including in the gallery. Tests try
the old rules, every allowed place and property and an unfiltered sheet.

### What I saw

- Inspected the list and three demos in Chrome at 375 and 1280, light and dark. Boats run in lanes, tags sit on shelves and slides tilt in a contact sheet. Checked all 18 map and label pairs at 375, keyboard focus, a live edit, the stop button and reduced motion. At five widths from 375 to 2560 the longest header fixture put the question up to 849px lower than the quiet page.
- Compared three private references with scratch rebuilds using 159, 77 and 24 invented cards. The gold numbered comb, five colours of tilted tags and lights in vented steel rows carried over. The picture stays clear of type. There is no reversing the columns, live scene, rearranging sections, renaming states or dressing the form. No private material ships.
- Measured 24 demo and quiet views against their actual backgrounds. Words need 4.5 to 1 (3 for large type), states 3 to 1 against their section and mean OKLab distance 0.10 from one another. Flat fills need 0.15 to leave room for stripes and rims. A green card on a green shelf failed as intended.
- Six of 400 generated views failed at first. Tilted titles needed solid backing, faint planned cards needed a continuous rim and the stripe on a green card needed its own ink. All 400 then passed, 399 with adjustments and none with the sheet disabled. The tests keep those 15 original seeds in both schemes. Removing lane repairs, the plate rim, key protection or the 0.15 margin made them fail.
- Broken settings, a 5 MB file, hostile rules and a sheet bypassing the filter left question pixels, controls and typing intact. Ten sends including controls reached a stand-in exactly once each. One interrupted-send test read the form too soon and passed on rerun. The branch now includes D1's fix and uses its delivery details in the fixture. B1 records D1 as a prerequisite because both touch the watcher and security notes.
- No people, blind matching, screen reader, Firefox or WebKit trial. See [open questions](../docs/open.md). Tests cannot judge the honesty of a picture or typeface.

### What changed in review

- All 426 combinations of place, property and map now paint. A background of `currentColor` changed with the ink and hid the words. It now gets a message. Contrast checks cover refreshes and alternating colours. Local variable headings use weights 400 to 900. The reader accepts a UTF-8 byte order mark and passed simulated Windows file checks.
- Clipping each label to stop stacked accents cut away up to 23% of ordinary title ink. The server now limits marks for display and the page clips whole project rows. All 31 writing samples kept their spelling, including in decomposed form. Invisible separators no longer restart the count. URLs were unchanged. A changed choice failed safely before sending. Ambiguous choices lose their buttons and a changed waiting ID makes the page read-only.
- At 375 and 1280, 60 title comparisons across six maps lost at most three pixels (0.6%) for Telugu, 0.3% for Thai and none for Burmese or Vietnamese. Phone titles get two lines and tiles give up their stitching. Raw stacks added directly to rows put no ink on neighbours’ words. Keyboard outlines matched with and without clipping. Removing each of seven protections in scratch failed the expected ink test.
- In Chrome, none of 431 tested separators let a tall stack through. A title with 120 interleaved marks changed zero pixels of the neighbouring question on both pages. The description changed zero pixels of the project name at 375 and 1280. Persian and Sinhala names with joiners loaded. Disguised reserved words still failed.
- Two different quoted marks survived in the text but looked identical on the buttons on this Mac. Letting the browser pick a sans-serif font made the buttons visibly different. A pixel test caught the difference and the second choice reached the stand-in exactly once.
- Inspected 16 demo, 12 scratch and four question views again in light and dark. Pixel tests cannot say whether every name reads naturally. No trials with readers of these scripts or on native Windows.

### What verification saw, at aa1ee61

The owner decided that B1 passes once the two faults of review 13 are
mended. Both are. Everything ran in scratch, on made-up boards.

- In a clean clone `tools/check.sh` passed: 572 tests, 549 passed and 23 skipped.
- Stacks of 120 marks with 14 separators changed no pixel of the project name, at 1280 and 375. With 12 of the separators the question above kept every pixel too. The two Hangul fillers are wide blanks, so the description wrapped and the page moved down, as with any long line. The same titles moved nothing on `main` or here. Of 1,120 separators, one let a stack past 3 em, and that is a letter: see below.
- Of 128,502 dates, units, currencies and sample words in 132 locales, nine changed. Each had the same mark typed twice, and one was a sample of mine.
- The question about two quoted marks showed both. Two tabs pressed the same choice twice each, and the stand-in got one answer, exactly as written. A draft with joiners outlived a changed look, a broken one, a removed one and a reload, and was sent as typed.
- Looked at all 16 demo pictures. Boats, shelf tags and slides can't be taken for each other in either scheme or width. The guide's starter and two quiet projects differ as well.
- Drew the three rebuilt looks again in 12 views and put the wide ones beside the originals. The comb, the tags and the rack come close. The live line keeps the device's scheme, so a dark look has a white strip on a light device.
- The real command opened a home left by `main`, and `main` opened it again afterwards. The owner's look won and arrived in the open page, and `off` worked. Ten bad looks (half written, 50 MB, deeply nested, links, a pipe, a folder, no permission, scripts and outside addresses) left all the cards on the page. Nine had a plain message when I looked, and the half-written one had not been read yet. Nothing ran, a listening server got no request, and no project file changed. After `kill -9`, and with two copies on one home, every project was still listed.
- 5,000 cards opened in about 0.4 s with each demo look and without one, and typing stayed. The list held 61 projects at 375.
- Yellow on yellow in a demo look, the old filter and a switched-off layout check each failed the test meant for them.

Passed on: 16 Arabic letters climb without any marks, on `main` too. That is on C3. In Photo Attic at 1280 the tops of a sixth line of words show under the “…” in the text tiles (`web/looks/looks.css:69`, the thick frame leaves less room). It is only untidy.

Not tried: people, Windows, Firefox, WebKit or a screen reader.

### For the following cards

Use `lookFor` for the full look, `web/looks/data.js` for list samples,
`/look/<slug>/<file>` for checked assets and `web/looks/invite.js` for
the invitation. Browser adjustments appear on the page. C3 can try
[the boundaries](../docs/looks.md#what-keeps-a-look-in-its-place).
