---
id: S1
title: The landing page
release: 0.3
size: L
needs: F2
owns: site/
state: done
---
# S1 · The landing page

agenttales.dev is where most people will meet it. It should show what AgentTales does before asking for anything.

## Build

- One page in plain HTML and CSS, with no framework, tracking, cookies or anything loaded from elsewhere. Study a few well-made pages for developer tools first, then make one that's its own. It should look like AgentTales and not like a template.
- In order: one sentence and a large true picture of a project page, the command to copy, *what was shipped* shown with real demo results (picture, film, words), *waiting for you* with a question being answered, the same page dressed for different projects, all projects at a glance, the boards it reads, how agents help, private by design, what it won't become, common questions, and the way to GitHub and the guides.
- Every feature that works is named somewhere on it. The full list is on a second page, `site/features.html`, grouped, with a picture for each group.
- Free and open source is said near the top. No price, sign-up, invented quote, invented number or logo of somebody who hasn't agreed.
- Links to addresses that don't exist yet go through one small list, so S4 can set them in one place.

## Done when

- Looked at wide, narrow, light and dark, and with pictures off. Nothing overlaps or scrolls sideways
- It reads and works with a keyboard alone and with a screen reader, and passes WCAG AA for contrast
- The first view weighs under 500 KB and shows in under a second here. Films wait until they're needed
- Every claim on it is true of `main` today, or is marked as coming

## Notes

### Built and checked on 29 December 2026

The tour and the illustrated feature list use plain HTML, a shared style sheet and one optional script for Copy. The green heading, figures and rows follow the app. Cloning and running with Node avoids relying on an unpublished npm name. The preview says when the clone and GitHub links will work. Nothing was published.

The last comparison with local main was `f346073`. The demo reads project files, which cannot receive answers. To show the real form and receipt we put the same example cards on a temporary Kangentic board. Both sends were restricted to a local stand-in. The shots include a planned card, so Paper Boats has all 20. Regenerating the pictures left no diff.

| Claim on the two pages | Checked against |
|---|---|
| Finished cards, text, pictures, silent films, sounds, filters, automatic picks, arrow keys and pull requests | `web/shipped/`, `src/shipped.js`, both films and the three quoted cards in `examples/` |
| Waiting, dates, agent messages, draft storage, sending, duplicate requests, delivery states and feedback | `web/ask/`, `web/feedback/`, `src/answers.js`, `src/boards/kangentic.js` and the pictured round trip |
| Figures, groups, focus and jump targets, active steps and planned work | `web/head/`, `web/map/`, `web/now/`, `web/next/` and the project captures |
| Project order, progress and error isolation | `web/app.js`, `web/projects/` and `src/watch.js` |
| Three readers, discovery, answer support, updates, last good copy and adding readers | `src/boards/`, `src/watch.js`, `docs/boards.md` and a simulated schema change |
| Agent instructions, saved files, worktrees and automatic evidence | `docs/agents.md`, `skills/show-what-shipped/`, `src/commands/shipped.js`, `src/shipped.js`. Ran the Rain example and checked its output |
| Commands, flags, isolation of the three-project demo, version, Node and licence | CLI help, `src/cli.js`, `src/commands/`, `package.json`, `LICENSE` |
| Import preview, matching renamed projects and copying selected results | `src/commands/import.js`, `docs/import.md` and `test/import.test.js` |
| Previewing startup, turning it on or off, checking status and removing startup files before uninstalling | `src/commands/login.js`, `docs/start-at-login.md` and `test/login.test.js` with the real login trial disabled |
| Local access, no account, model or tracking, answers only on request, removal and read-only mode | `SECURITY.md`, `src/server.js`, `src/config.js`, `src/answers.js`, `web/page.js` and the read-only capture |
| Colour, keyboard and narrow views | `web/app.css`, the gallery controls and browser tests |
| Limits and future work | `docs/plan.md` and the open cards. All 38 working entries link from the tour. Ten entries say Coming, including individual project looks. The three headers show the current default style |

### Measurements

Both pages served under a folder on loopback. Inspected wide and narrow, light and dark, including blocked pictures and disabled scripts. The command wraps on a phone and copies as two lines. Empty frames keep space for the pictures and show their descriptions. No overlaps seen. Tests at 1280, 760, 375 and 320 pixels found no horizontal scroll, including at 200% text size.

| Page | Largest first load in bytes | 1280 light | 1280 dark | 375 light | 375 dark |
|---|---:|---:|---:|---:|---:|
| Tour | 236,825 | 72 / 184 | 88 / 120 | 60 / 76 | 56 / 76 |
| Features | 87,657 | 56 / 116 | 56 / 64 | 44 / 48 | 52 / 80 |

Times are median / worst largest contentful paint in milliseconds, five fresh Chrome contexts per cell. One-minute Mac load went from 143 to 144. Bytes are response bodies before scrolling. Posters load even below the fold. Only one project image loaded and no film or audio was requested before play. The browser tests use pairs after a busy run timed out starting four contexts.

Tab reached the skip link, navigation, links, Copy and native players in order with focus rings. Enter copied both lines to a stand-in clipboard. A refused copy selected them. The accessibility tree had named controls and landmarks. The tour goes from its headline through the demo, results, question, projects, boards, agents, privacy, limits, questions and next steps. The second page goes from Every feature through the directory to eight groups, each with feature headings.

Minimum measured text contrast was 5.58:1 in light and 7.54:1 in dark. A scratch run of axe-core 4.10.3 found no violations in the eight views. It left the narrow demo commands and wide feature command for contrast review, and both films for caption review. The demo commands measured 14.78:1 and the feature command at least 16:1. Neither film has a sound track. Each has an adjacent description.

### Still to try

A fresh agent identified the audience and both commands, then pointed out that the release date and demo restrictions were unclear. The page now explains availability before Copy and distinguishes the read-only demo from replies on Kangentic. Nobody tried the site with a screen reader. Walk both pages by heading with VoiceOver, play the films and use Copy in Safari and Firefox. Show a newcomer the first screen for ten seconds, hide it and ask who it helps and what they would do next. Live delivery to a real card remains untried here.

### Review follow-up

The first pass left the two questions for people only in these notes. Both trials now have steps in [Open questions](../docs/open.md), with a regression test. The layout and clone decisions are in [the plan](../docs/plan.md#decisions-so-far). Import and start at login both landed before the recheck, so both pages now include them and link to their guides.

At 1200 pixels the first command broke after `git clone` even though Copy returned two commands. With slightly less padding the command fits on one line there. At phone widths a hanging indent shows which lines belong together. Tests reproduced the original wrap and the missing entries before the fixes. Nobody tried the revised pages in Safari, Firefox or VoiceOver.

### Verification

Checked on 29 December 2026 at `af33e01`, in a fresh clone, with `main` still at `f346073`. `tools/check.sh` passed with 129 tests and one skipped, the real launchd trial.

- **Views.** A separate overlap, clipping and contrast check in Chromium 156 found nothing on either page. It covered eight widths from 1920 to 320 pixels in light and dark, five widths with pictures refused and five at 200% text size. It did catch a planted overlap and planted faint text. Both pages were also read from top to bottom in screenshots. With pictures refused on a phone, all the descriptions fit.
- **Keyboard and contrast.** The suite's real Tab presses passed. In the browser pane the skip link, focus ring, a double press on Copy and the film worked. The lowest text contrast was 5.58:1 in light and 7.54:1 in dark. The accessibility tree has names for everything. Nobody listened with a screen reader. That is in [Open questions](../docs/open.md).
- **Weight and speed.** The tour's first load is at most 236,338 bytes and the features page 87,170. Over 40 loads the slowest largest paint was 136 ms, with a one-minute load near 190. No film or sound was fetched before play and nothing came from elsewhere.
- **Claims.** All 31 pictures, both films and the sound file were opened or measured, and they match their words. Taking them again gave identical files. The two demo commands ran from a new clone, listened only on `127.0.0.1`, stopped cleanly and changed nothing. Add, remove, status, doctor, read-only, the login preview and the Rain example did what the pages say. The four outside sites answered.
- **Trying to break it.** The link list refused a script tag, `javascript:`, plain `http`, a tag in the clone command and an unknown name, and left the pages alone. Two picture runs at once, one in a folder where earlier runs had been stopped, left no difference.

Two small things, neither in the way:

- `agenttales shipped` without `--project` does not recognise a project that is a subfolder of another repository, such as `examples/demo` in the clone. It says to add `--project`, which works. A project in its own folder, its own repository or a worktree is recognised. This was so before this card. C2 may want it.
- Stopping `take-pictures.js` with SIGTERM left its headless Chrome running until it was stopped by hand. Ctrl+C did not. Both leave a folder in `build/scratch/`, which Git ignores.

### Handoff

Site helpers and tests live in `site/_tools/`. Exclude that directory when publishing. S2 can add `site/demo/` and update the browser-demo entry. S3 can run `node site/_tools/take-pictures.js` and check the inventory in both directions. S4 can extend `site/_tools/links.json` and the file loop in `site/_tools/links.js`. Run the script to write links, or add `--check` to compare. Replace the clone instructions and update the release question when npm is ready.
