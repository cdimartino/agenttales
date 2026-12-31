---
id: S6
title: Bring in the approved landing page
release: 0.3
size: M
needs: S2
owns: site/home.css, site/copy.js, site/site.css, site/_tools/, docs/landing-page.md, docs/open.md
state: done
---
# S6 · Bring in the approved landing page

The owner made the page with Claude and approved it on 30 December 2026. See [the brief](../docs/landing-page.md). The tag `landing-approved` (`dea9af6`) settles any doubt. The branch tip `0041176` adds the brief.

The board orders S6 before S3. The shared files are `site/index.html`, `site/features.html` and `site/pictures/`, which S3 owns for its follow-up. The header lists the other paths to avoid scheduling those files twice.

## Build

- Squash the local landing branch into the card branch so the rebase at landing does not replay the conflict. Keep one plain link to `demo/`. Attach a picture and say why it goes there.
- Match the feature directory to the page and mend its broken link to `index.html#try`.
- Keep the protections in the site tests, adding checks for scrolling, contrast, questions and the film.
- Remove pictures only the old page used and bring `take-pictures.js` in line with the showcase.
- Keep “What did your agents do last night?”, all ten screens in order and every word. Keep one screen per scroll and `RESISTANCE` at 150. Only the example band changes colour, for Ridgeline, Stockwell and Switchover. People come first. Reading the code is still worth doing. Record any conflicting requests under *For the owner*.

Leave `examples/` and `site/demo/` alone. The owner chose these three projects for both demos on 30 December. S7 makes the change after S6. Keep the launch claims for L1. Publish nothing.

## Done when

- Compare with the tag side by side at 1440, 900 and 390 wide in light and dark. Only the demo link differs.
- All site checks pass and each new check has been seen to fail.
- First load stays under 500 KB and one second with no outside requests.
- Try Safari, Zen and heading navigation with VoiceOver as far as existing rights allow. Record the remaining trials, including a real mouse and trackpad, in [open questions](../docs/open.md).

## Notes

### Built and checked on 30 December 2026

Squashed the branch through `0041176`. Demo goes between Features and Guides so visitors see it on arrival without moving the headline, command or pictures. The footer sits outside main to expose the content information landmark. At 320 px the menu gaps shrink. At 200% text the example labels used to spill outside their tabs, reaching 423 px in a 375 px window. They now wrap within the tabs.

Compared all ten screens at 1440 × 900 and the whole page at 900 × 844 and 390 × 844, light and dark. Held both films on the poster. Against the archived tag, removing just the new link gave identical text and **zero different pixels** in all 24 captures. With the link present, differences were confined to the menu. The task pictures pair the tag on the left with S6 on the right. The same interaction tests passed on both versions.

The feature directory uses the shared style and a continuous scroll. Checked its 46 working entries and two upcoming ones, including the seven changes described in [the brief](../docs/landing-page.md). Reviewed both pages wide and narrow in both schemes. The browser tests also covered missing pictures, disabled scripts, keyboard focus, both Copy buttons with a stand-in clipboard and selection when permission is refused.

The picture command reproduced the approved screenshots byte for byte and added two Ridgeline maps. It also made four pairs for the directory. With a project look, the board warning appears below the header. The first crop missed it, so the command now measures through the warning. Removed 25 unused files. Neither demo changed.

### Checks seen to fail

The unadapted suite failed 11 of 16 results. The revised site and browser demo suites passed all 43 results. Temporary faults were removed after each trial.

| Check | Break and observed failure |
|---|---|
| Trials, local resources and links | Old S1 rows, an imported stylesheet, missing Demo and the stale try fragment failed their checks |
| Order, commands, boards, examples and directory | Replaced the all-projects ID, a command, Beads, the subscription count and the directory link. All five checks failed |
| Wrapping, names, focus and pictures off | A narrow command took three lines. Removing alternative text and the focus outline broke layout, keyboard and fallback checks |
| Ten screens | Dropping the last screen class lost the 900 px part at 8100 |
| One screen per gesture | Without the coasting guard, a fading flick from 900 ended at 2700 instead of 1800 |
| Light touch | Resistance 50 gave no nudge for a 100 px event |
| Tall section and small window | Disabling the room check skipped the bottom. Removing the size guard lost the ordinary 100 px scroll |
| Three examples | Grey Stockwell ink failed contrast. With the approved colours the lowest example reading was 7.70 to 1 and only that band changed |
| Ending | An unmasked map across the screen reduced the line below the heading to 1.00 to 1 |
| Questions | Removing the shared name left several answers open |
| Film | Automatic preload fetched the film early. Ignoring the stop flag lost Pause on return and played under reduced motion |
| Directory | Missing shared styles, forced snapping and the old brand each failed a separate check |
| Unused media | Two old map files escaped the first cleanup. The exact path check caught them |

### Size and speed

Response bodies before scrolling, at 1280, 760, 375 and 320 px in both schemes. Largest contentful paint in milliseconds is median / worst over five fresh local Chrome contexts per cell. One-minute machine load went from 49.5 to 46.4.

| Page | Heaviest first load | 1280 light | 1280 dark | 375 light | 375 dark |
|---|---:|---:|---:|---:|---:|
| Tour | 481,658 bytes | 76 / 76 | 76 / 84 | 52 / 72 | 32 / 56 |
| Features | 160,527 bytes | 44 / 72 | 44 / 52 | 48 / 72 | 48 / 60 |

No outside requests, opposite-scheme pictures or early film or sound downloads. Minimum measured text contrast on solid or blended backgrounds was 6.10 to 1 for the tour and 5.80 to 1 for Features. No horizontal scroll, including at double text size.

### For the owner

At 1440 × 900, a private WebKit view and headless Zen 1.28b both nudged about 23 px, settled back to zero, then moved to 900 on a push. Checked all three palettes, playback and pause, and the ending at 8100. No personal profile or Safari automation setting was used.

The accessibility tree for the tour starts with one level-one headline. Level two runs through examples, changes (with level-three On your board and In AgentTales), results, answers, projects, agents, boards, privacy, questions and the ending. Features starts with Every feature, then Find a feature, eight groups with 48 level-three entries, then Where to go next. Both pages expose banner, navigation, main and footer landmarks.

Nobody listened with VoiceOver or tested physical scrolling, personal Safari and Zen settings, or a newcomer’s first impression. [Open questions](../docs/open.md) gives the trials. The approved npm and public repository wording stays for L1. S7 will align the two demos. Nothing was published.

### Verified on 30 December 2026

Checked `ec83490` from a clean clone. `tools/check.sh`: 600 tests, 577 passed, 23 skipped, none failed and no site test skipped.

- **Same as approved.** Against a fresh archive of `landing-approved`, with the Demo link removed: all ten screens at 1440 × 900 and 1920 × 1080 and whole pages at 900 and 390, light and dark, had no differing pixel and the same words. With the link, only the top menu differed. `site/copy.js` is the same file.
- **Same behaviour.** Both versions gave the same result for a 50,000 px wheel event, scrolling past either end, quick reversals, a change of direction or window size half way through a move, reduced motion, six windows from 991 × 640 to 3840 × 2160, unknown fragments and three quick presses of Copy or Play. Smooth scrolls to the end and back stopped at 8100 and 0.
- **The checks can fail.** Broke 21 scratch copies one at a time: coasting, resistance (twice), room, window size, a missing screen, moving the screen itself, order, headline, questions, film (twice), example colours, ending, Demo link, `#try`, an unused picture, S6 trials, and the directory's styles, snapping and menu. The matching check failed each time and an unbroken copy passed.
- **Weight and speed.** At most 481,658 bytes for the tour and 160,527 for Features. No request left the local server. Largest contentful paint was 32 to 112 ms over three loads of the tour and 24 ms on one load of Features. The approved page took 36 ms twice.
- **Features.** All 48 cells reach their entry, every picture loads, and the film and sound play. The Demo link opens the browser demo.
- **Pictures.** `take-pictures.js` gave every file back byte for byte, also when run twice at once. Stopped half way it changed no tracked file and left no Chrome running. It did leave its working folder in `build/scratch/` and a temporary browser profile. The next run succeeded.
- **Safari and Zen.** Looked at the builder's WebKit and Zen pictures, which match Chrome. Those trials were not repeated here. VoiceOver was not run. The heading order was read from the page and has no gaps. [Open questions](../docs/open.md) holds what people still need to try.
