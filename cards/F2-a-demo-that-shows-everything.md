---
id: F2
title: A demo that shows everything
release: 0.2
size: M
needs: 
owns: examples/, docs/pictures/
state: done
---
# F2 · A demo that shows everything

The demo is what a stranger sees first, and the landing page is built from it. It started with one made-up project and four pictures.

## Build

- Three made-up projects of different kinds: *Paper Boats*, grown, one that isn't a game (an app or a website), and one that is mostly words, such as a command-line tool. No real project, person or company.
- Between them: finished pieces shown by picture, by short film, by sound and by words alone, a question with choices, a sign-off that links to a pull request, a card that is stuck, work under way, and work to come.
- The art is original and made by scripts kept in `examples/`, so that it can be made again. It should look like real results from real work, not placeholders. Keep all of it under 5 MB.

## Done when

- `agenttales demo` shows all three projects and each kind of result above
- Every picture, film and sound has been opened and matches its words
- Running the scripts again gives the same files
- Nothing in it is copied from anybody, and nothing names a real project of the owner's

## Notes

Paper Boats has 20 cards, The Borrowing Shed has 12 and Photo Attic has 10. Of the 24 finished pieces, 11 are words alone. Four cards are being worked on, two need the owner and one has stopped. The rest are to come. B2 can use Paper Boats card 9 for choices. For now the three numbered choices live in the question detail. The link on Shed card 8 is deliberately an example and cannot merge anything.

F1 added discovery of every example folder while F2 was being built. The command uses F1’s folder discovery and keeps projects with the same name separate. The optional waiting dates were left out because the command interprets only start and finish numbers as days ago. A fraction in a waiting date showed up as 1970. The separate `setUp(into, now)` in `examples/setup.js` lets the site use a fixed time and stable source folder names for repeatable screenshots.

The examples take 2,290,957 bytes including the scripts and tests. Both eight-second sounds peak at −3 dB and start and end at zero. Their mean levels were −20.0 dB for frogs and −18.4 dB for rain. The new 1260-pixel documentation picture is 129,407 bytes.

### After review

The first pass treated the file list too narrowly and left the old one-project wording in place. The review required four small exceptions outside `owns`. The README, CONTRIBUTING.md and `src/commands/demo.js` now say three made-up projects. The listening question is in `docs/open.md` as required by the delivery rules. Both regression tests failed before these edits and passed afterwards.

Two film checks running together used the same output name. One failed and a temporary movie appeared in the gallery folder. With a private temporary directory per check, the same Node 22 and 24 runs both passed and the gallery stayed unchanged.

### What was checked

- The command test first found one project. After rebasing on F1 it checks all three, every kind of result, HTTP status and content type for each of the 15 files, and cleanup on exit. The first checks also caught a missing file, an extra file, an outside address, a changed colour, a changed pitch, a changed film frame and an extra byte in a film.
- All 35 tests passed. All four pages were checked in light and dark at 1280 and 375 pixels. The phone shelf headline needed moving to fit the gallery crop. The existing viewer can compress tall pictures vertically in a short desktop window. Open the picture itself for the full proportions.
- All the artwork, including the lettering and sounds, comes from the code in `examples/make/`. Paper Boats keeps the name on the card. Unrelated games share it. None of their work was used. Checked 15 registered names locally. None occur in the example stories or art.
- Run `node examples/make/make.js` to remake everything, or add a file name to remake one. Only remaking films needs ffmpeg with libx264. Removing all outputs and rebuilding on this Mac with Node 26.15 and ffmpeg 9.1 gave identical bytes, including the manifest. `node examples/make/make.js --check` passed on Node 22.15, 24.0 and 26.15. PNG compression can vary, so the check compares decoded pixels. The two silent films run for six seconds each at 20 frames per second.
- A second agent identified the pictures without their captions. We separated two overlapping boats and showed the selected paper on the night boat. All pictures were opened full size, both films played muted to the end and both sounds were checked silently by their samples, levels and spectrograms. No people have tried the demo. Do the two sounds suggest a pond, and is either unpleasant? Open Paper Boats and choose *Sound of the pond* to try them.

| File | Title | What was seen |
|---|---|---|
| first-boat.png | The first boat on the water | One red sail above a folded white hull |
| rain-on-the-pond.png | A boat caught in the rain | Slanting drops, dark hills and a red sail |
| three-boats-racing.png | A race in the evening | Three sails against the sunset |
| choosing-a-sail.png | The four sails | Four colours with Lagoon selected |
| patterns.png | Four papers to fold | Waves, dots, checks and stars |
| night.png | Moonrise and five lanterns | Full moon, five lights and the dotted paper |
| frogs.wav | Frogs on a still evening | Nine separate pulsed calls over low noise |
| rain.wav | Rain on the pond | Steady noise and short rising drops |
| race.mp4 | A replay from start to finish | Three boats set off and Poppy crosses first |
| shelf.png | Twelve things to borrow | Twelve illustrations, three on loan |
| borrow.mp4 | Booking the step ladder for the weekend | Pick the ladder, select two days, get confirmation |
| calendar.png | Saturday 13 and Sunday 14 selected | Both days in green with a two-day button |
| mobile-shelf.png | Two things across on a phone | Two columns and a search box |
| mobile-dates.png | The whole month on a phone | All 30 days above the button |
| doubles.png | Two pairs with different names | 128 photos, 126 distinct, two extra copies |

### Verification, 29 December 2026

Run on a clean clone of `97f2576`.

- `tools/check.sh` passed: 35 of 35, in 28 seconds at a load of about 160.
- `agenttales demo --no-open` showed three projects with 20, 12 and 10 cards. Between them: 11 pictures, 2 films, 2 sounds, 11 pieces in words alone, the question with three choices, the sign-off with its pull request link, one stopped card, four being worked on and 11 to come. All 15 files arrived with the right type.
- Opened all 11 pictures at full size, 15 frames of each film, and the spectrogram and level of both sounds. All match their titles and words. In the page the race film played muted to its end, and the pictures and sounds loaded. The booking film's muted playback in the hidden test pane stopped at 0.6 seconds, so it was checked by its frames and by decoding it to the end. The sounds were not heard.
- Deleted every picture, film and sound and `made.json`, and ran `make.js`: all came back byte for byte. `--check` passed on Node 22.15 and 24.0.
- Killed a remake after 3 seconds and ran it again: the same files, nothing left over. Two remakes at once also gave the same files. An unknown file name and a missing ffmpeg each end with 1 and say why.
- None of the owner's project names in `examples/` or the commit messages. The only links go to `example.com`. No fonts or outside pictures are read. The examples take 2,290,957 bytes.
- Two demos at once did not disturb each other. Ctrl+C and SIGTERM removed their folders. A foreign `Host` got 403.
- A planted example with markup in its names, a link to a file outside, paths outside its folder, a page as a picture and a `javascript:` link: the markup stayed text, and only a false `.png` inside the folder was shown, as a broken picture. With 10,000 cards added the demo still started, in 10 seconds.
- Looked at all three projects in dark at 1280, and Paper Boats in light at 375. No console messages and nothing scrolled sideways.

Small things left as they are. None is new in this card's code.

- Ctrl+C about 0.1 seconds after starting the demo can leave its temporary folder, about 2 MB. So does killing it outright.
- An example that isn't valid JSON stops the demo with a parser message that does not name the file. Only somebody editing `examples/` can meet it.
- A 3,000-letter word in a title scrolls the page sideways. The demo has none.
