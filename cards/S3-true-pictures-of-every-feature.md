---
id: S3
title: True pictures of every feature
release: 0.3
size: M
needs: S2, C5, B5, S6, S7
owns: site/index.html, site/features.html, site/pictures/, docs/pictures/, tools/take-pictures.js, README.md, docs/guide/, docs/landing-page.md, docs/plan.md, docs/open.md, docs/later.md, site/_tools/, site/site.css
state: done
---
# S3 · True pictures of every feature

By now everything on the page exists, so every picture can be of the real thing.

## Build

- `tools/take-pictures.js` takes every picture and short film on the site and in the README from the demo, so they can be taken again after any change.
- Go through every feature in the guides and the command list. Each is on the site with an example that shows it: a picture, a short film, or real output. Remove what isn't true.
- A picture for when somebody shares the link, an icon, and alternative text that says what each picture shows.

## Done when

- A table in the notes gives each feature, where the site shows it, and with what. None is missing
- Every picture has been opened, is current, and shows only made-up projects
- The page still meets S1's limits on weight and speed

## The landing page is being made with the owner, 30 December 2026

The owner is making the look of agenttales.dev’s front page together with Claude in the project, outside this board, until they like it: "I want you to work on the landing page with me here and iterate until I like the way it looks." This wins over the text above. Take the pictures and films, and do the features page and the README. **For the front page, supply pictures under steady names and change nothing else in `site/index.html` or its styles,** unless the new page has been brought in by then. If it has, keep its look and only swap in true pictures. Name in the notes any feature that the front page still has to show. Do not wait for the new page.

## The approved landing page, 30 December 2026

The owner approved the new front page. S6 brings it into `site/` before this card starts, with its brief in `docs/landing-page.md`. This replaces what this card said earlier about the front page being made elsewhere. Use its pictures and scripts in `site/_tools/showcase/`: run them again so that every picture is current, and do not remake the page. Its look, order and words stay as approved. What the features page, the README and the guides show is still this card’s.

The app’s demo changes to Ridgeline, Stockwell and Switchover in S7, before this card. Every picture shows those, never the old three.

## Notes

### What changed

All 55 working entries have examples in 49 rows. The two things still to come are separate. Tests map the 12 guides and their 22 section headings, check the command list and flags, rerun the command excerpts and compare quotes with their sources. The table below comes from the finished rows.

The approved tour still shows an earlier moment with 7, 6 and 6 cards finished and one question waiting. The full 41-card demo has 8, 6 and 6 finished and two waiting. The README now shows eight finished for Ridgeline. Its caption explains why the made-up Kangentic board can take answers while the file demo cannot. Only a local stand-in received the example answer and feedback. Five guides have light and dark examples.

We corrected the instructions for adding readers and the testing claims for Windows and Linux. The empty page now shows the instructions after a real search. Guides links go to the guide directory. The Mac app's shortened `--list --demo` report shows the two waiting projects. One attempt to capture just the menu window returned no image in either appearance. We kept the report. No app installation or login change.

A few surprises affected the pictures. A nested demo could find the enclosing Git worktree when saving a result. Git discovery now stops at the scratch folder. A viewer still closing could leave a blank frame. The film waits for it. Reserving space for lazy pictures kept the next link in view when tabbing.

### What we checked

`node tools/take-pictures.js --check` reported **88 files match byte for byte.** Chrome 159.0.8154.113, ffmpeg 9.1 and cwebp 1.6.0 on Apple silicon. The first run also reproduced every existing file before the changes. A deliberate colour change and altered output in a scratch copy produced differences. Interrupting a capture cleaned up its scratch folder. The capture checks visible text for private paths and account names before each shot.

I opened the pictures listed below, including both versions of each pair, and inspected the film sequences from beginning to end using frames without playback. All project images show only Ridgeline, Stockwell or Switchover. I also checked the page at desktop and phone widths in both appearances.

| Opened | Files under `site/pictures/` unless specified |
|---|---|
| Tour, each as `.webp` and `-dark.webp` under `show/` | all, ridgeline-ask, ridgeline-open, ridgeline-page, ridgeline-phone, stockwell-page, stockwell-phone, switchover-page, switchover-phone |
| Features, each as `.webp` and `-dark.webp` | projects, find, not-shown, failures, browser-demo, look-made, gallery, map, focus, sign-off, progress, figures, next, question, draft, feedback, looking, picked, found, broken, empty, saved, read-only |
| README and guide, each as `.webp` and `-dark.webp` under `docs/pictures/` | ridgeline, guide |
| Single views | screens-light.webp, screens-night.webp, show/maps-with-no-signal.webp, show/an-order-ready-to-send.webp, show/checkout-before-and-after.webp |
| Silent films and their posters, each as `.mp4` and `.webp` | show/following-a-route (8 s, 454,419 B), results (18 s, 323,540 B), answer (9 s, 103,237 B), live (12 s, 244,013 B) |
| Artwork and previews | show/boot.svg, show/hills.svg, show/box.svg, show/plug.svg, icon.png (180 square), share.png (1200 × 630, also checked at 300 and 600 wide) |
| Audio checked by file and samples only | off-route.wav (2 s) |

The full gallery and project list kept their detail at 95–98 KB and 78–81 KB respectively, above the 70 KB aim. Both pages stayed below S1's 500,000 B and 1,000 ms first-load limits. No film or sound fetched before play. Each largest contentful paint range covers five fresh local Chrome contexts. The one-minute load average went from 24.3 to 17.2 on 30 logical CPUs. These are local measurements.

| Page and width | Light bytes | Light paint (ms) | Dark bytes | Dark paint (ms) |
|---|---:|---:|---:|---:|
| Front 1280 | 478,099 | 60–84 | 478,485 | 60–68 |
| Front 375 | 482,677 | 32–72 | 481,477 | 40–52 |
| Features 1280 | 341,114 | 40–56 | 342,394 | 40–52 |
| Features 375 | 273,590 | 40–52 | 273,590 | 40–56 |

Full-page screenshots of the front page matched `c86ede2` byte for byte at 1440, 900 and 390 in both appearances with the film held at its poster. The approved words, order and pictures stay in place.

### What remains off the front page

Features demonstrates sounds, filters, keyboard navigation, automatic picks, question history, drafts, receipts, sign-off, feedback, making a look, using find and sort, hidden or broken boards, live updates, the Mac menu report, readers, reporting from worktrees, import, first run, status, diagnostics, problem reports, login and local controls. S4 can use the new site and share addresses for the generated browser demo, which still has no share tags.

No newcomer tried finding a feature. VoiceOver, the live link preview in messaging apps, Windows and a Linux desktop remain untried. See [open questions](../docs/open.md).

### Verification, 30 December 2026

Run on `9313661` from a clean clone. One-minute load was 34 to 66 on 30 logical CPUs.

| What was run | What it showed |
|---|---|
| `tools/check.sh` | Passes. 644 pass, 0 fail, 23 skipped. 15 are menu bar tests, which run only when asked for with a setting. The rest are mostly trials that need a real Beads, Backlog.md or Task Master, or the owner’s leave to try login |
| `node tools/take-pictures.js --check` | 88 files match byte for byte, in 37 seconds |
| The table below against the page | 55 rows and 55 working entries, same names. Each picture, film or sound a row names is beside its entry. All 57 cells in the directory lead somewhere |
| Every picture opened, both versions of each pair | Only Ridgeline, Stockwell and Switchover. No home path, account name or editing metadata in the files |
| Films | Looked at each held state of the three new films, and the route film once a second. All four films and the sound played to the end in Chrome, muted, on the features page. The sound is the same file as the demo’s |
| First load, five fresh contexts for each page, width and scheme | Front page 477,725 to 482,303 B, painted in 48 to 80 ms. Features 273,216 to 342,020 B, 40 to 60 ms. No film or sound fetched before play |
| Features page at 320, 390, 768 and 1280, light and dark | Nothing wider than the page, no broken picture, no dead link within the page |
| The approved tour | `home.css` and every tour picture are unchanged. Only the head tags and the Guides address differ in the HTML |
| Menu bar app built from the clone, `--list --demo` | Two waiting, in Ridgeline and Stockwell, as the page says |

Then we tried to break the capture. Nothing published was damaged.

- Stopped eight times, with Ctrl+C’s signal and a plain stop, after 1, 4, 9 and 16 seconds. No tracked file changed and no Chrome was left. One stop left a small made-up project folder in `build/scratch/`, probably because it came before Chrome had started.
- Two checks at once in one folder both matched all 88 files.
- A swapped picture, a damaged one, a missing film and an altered count were each named by `--check`. A normal run put all four back.
- Without cwebp or Chrome it stops with an error that names what is missing and changes nothing.
- A card title with a closing tag and a script came out as plain text. A title with a home path was refused. A board of 8,015 cards took 4 seconds with `--output`.
- `~/.agenttales` was not written to by `--output`. The full capture sets its own home.

Small faults, none of which stops the card. The empty page’s picture gives Kangentic’s place as `~/kangentic`, which is the capture’s own folder. On a Mac the app looks in `~/Library/Application Support`. The review’s four small points still stand.

Not tried: sound by ear, VoiceOver, messaging apps, Windows or a Linux desktop.

### Feature inventory

Media paths start at `site/pictures/`. Each paired still also has its dark version listed above.

| Feature | On the features page | Example |
|---|---|---|
| Pictures, films and sounds | [#gallery](../site/features.html#gallery) | `show/ridgeline-open.webp`, `show/following-a-route.mp4`, `show/following-a-route.webp` |
| Plain words | [#words](../site/features.html#words) | `show/ridgeline-open.webp`, `show/following-a-route.mp4`, `show/following-a-route.webp` |
| Trail sounds | [#sound](../site/features.html#sound) | `off-route.wav` |
| Gallery filters | [#filters](../site/features.html#filters) | `gallery.webp` |
| Arrow keys | [#keys](../site/features.html#keys) | `results.mp4`, `results.webp` |
| Automatic picks and pull requests | [#sources](../site/features.html#sources) | `picked.webp` |
| Better automatic pictures | [#better](../site/features.html#better) | `looking.webp` |
| Questions and their history | [#questions](../site/features.html#questions) | `question.webp` |
| Answers and drafts | [#reply](../site/features.html#reply) | `draft.webp` |
| Choice buttons | [#choices](../site/features.html#choices) | `answer.mp4`, `answer.webp` |
| Delivery and repeat protection | [#receipts](../site/features.html#receipts) | `answer.mp4`, `answer.webp` |
| Sign-off links | [#sign-off](../site/features.html#sign-off) | `sign-off.webp` |
| Feedback to the backlog | [#feedback](../site/features.html#feedback) | `feedback.webp` |
| Project figures | [#score](../site/features.html#score) | `figures.webp`, `progress.webp` |
| Work in progress | [#progress](../site/features.html#progress) | `figures.webp`, `progress.webp` |
| Card map by plan | [#cells](../site/features.html#cells) | `map.webp` |
| Work to come | [#next](../site/features.html#next) | `next.webp` |
| Project looks | [#looks](../site/features.html#looks) | `show/stockwell-page.webp` |
| Have a look made | [#look-made](../site/features.html#look-made) | `look-made.webp` |
| Look commands | [#look-commands](../site/features.html#look-commands) | look list, off and on |
| One project list | [#list](../site/features.html#list) | `projects.webp` |
| Progress bars and totals | [#meters](../site/features.html#meters) | `projects.webp` |
| Find and sort boards | [#search](../site/features.html#search) | `find.webp` |
| Hidden boards | [#hidden](../site/features.html#hidden) | `not-shown.webp` |
| Separate board errors | [#failures](../site/features.html#failures) | `failures.webp` |
| Menu bar app | [#menu](../site/features.html#menu) | Mac app’s --list --demo report |
| Kangentic | [#kangentic](../site/features.html#kangentic) | status on the two-card fixture |
| Backlog.md | [#backlog](../site/features.html#backlog) | add and status on Backlog.md |
| agenttales.json | [#file](../site/features.html#file) | add and status on a file board |
| Beads | [#beads](../site/features.html#beads) | Excerpt from docs/guide/beads.md |
| Task Master | [#task-master](../site/features.html#task-master) | add and status on Task Master |
| GitHub Issues and Projects | [#github](../site/features.html#github) | Excerpt from docs/guide/github.md |
| Updates | [#follow](../site/features.html#follow) | `live.mp4`, `live.webp` |
| The last good copy | [#last](../site/features.html#last) | `broken.webp` |
| Adding a reader | [#reader](../site/features.html#reader) | Excerpt from docs/boards.md |
| Saving a result | [#save](../site/features.html#save) | `saved.webp` |
| Git worktrees | [#worktrees](../site/features.html#worktrees) | shipped from a linked worktree |
| Reporting skill | [#skill](../site/features.html#skill) | Excerpt from docs/guide/what-was-shipped.md |
| Needs you | [#ask](../site/features.html#ask) | Excerpt from examples/ridgeline/agenttales.json |
| Attachments, commits and summaries | [#find](../site/features.html#find) | `found.webp` |
| Importing earlier results | [#import](../site/features.html#import) | import preview from docs/import.md |
| First run | [#first](../site/features.html#first) | `empty.webp` |
| Open and demo | [#open](../site/features.html#open) | demo --no-open and demo --remove |
| Port and browser options | [#port](../site/features.html#port) | demo --no-open and demo --remove |
| Add and remove | [#add](../site/features.html#add) | add, remove and add again |
| Status and JSON | [#status](../site/features.html#status) | status and status --json |
| Doctor, help and version | [#doctor](../site/features.html#doctor) | doctor and doctor --report |
| Problem report | [#report](../site/features.html#report) | doctor and doctor --report |
| Start at login | [#login](../site/features.html#login) | Mac login on --dry-run |
| Browser demo | [#browser-demo](../site/features.html#browser-demo) | `browser-demo.webp` |
| Local connection | [#local](../site/features.html#local) | Host rejected by the local server |
| Node alone | [#node](../site/features.html#node) | npm ls |
| Read-only mode | [#lock](../site/features.html#lock) | `read-only.webp` |
| Light, dark and narrow views | [#screens](../site/features.html#screens) | `screens-light.webp`, `screens-night.webp` |
| Keyboard controls | [#keyboard](../site/features.html#keyboard) | `focus.webp` |
