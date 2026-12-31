# The landing page, as approved

Chris approved this design on 30 December 2026. The exact version is the Git tag `landing-approved` (`dea9af6`) on the branch `landing` in the owner's private copy. That tag settles any doubt. This page says what to keep and what is left.

## Where things are

| Path | What it is |
|---|---|
| `site/index.html`, `site/home.css`, `site/copy.js` | The page, its style and its small helpers. `site.css` is now only for the features page |
| `site/pictures/show/` | Every picture and the film the page uses. All of the real app except the results the example projects show off |
| `examples/ridgeline`, `stockwell`, `switchover` | The three example projects: cards, looks and results |
| `site/_tools/showcase/draw/` | `terrain.py` makes the contour map. `draw.mjs` makes the results and the film (needs ffmpeg) |
| `site/_tools/showcase/board.mjs` | Isolated fixtures, example folders and capture clock shared by the picture scripts |
| `site/_tools/showcase/capture.mjs <project>`, `all.mjs` | Photograph one project or the list in the real app |
| `tools/take-pictures.js` | Rebuild site, README and guide media and the command excerpts |

## Keep exactly as approved

- **Headline:** "What did your agents do last night?", with "AgentTales visualizes the work your coding agents do." beside it.
- **Ten screens in this order:** headline over three project pages, the example, what changed, four kinds of result, answering, all projects, agents writing it up, boards and privacy, questions, ending. Keep the wording of each.
- **One scroll, one screen.** Every part fills the window at 62rem by 40rem and larger. CSS snapping does this for keys, touch and the scrollbar. `copy.js` does it for the wheel, because Chrome springs back after a single notch with CSS alone. Smaller windows and phones scroll normally.
- **Resistance.** `RESISTANCE` is 150. A light touch nudges what's inside the screen by up to 34 pixels and it settles back. Move the contents, never the screen itself, or it stops in the wrong place.
- **The example is a band of its own.** Only that band changes colour with the chosen project. The rest keeps AgentTales' own look.
- **Believable projects.** Each card should make sense to somebody who owns that project.
- **People first.** "See what changed for the people who use it". Never suggest that not reading the code is a benefit. The code is something to go on and review.

## What landed on the S6 branch

The approved tour supersedes S1’s project-page layout and clone command. Demo sits between Features and Guides on both pages so it is visible at once without moving the headline, command or pictures. The directory uses the same type, colours, menu and map. It scrolls freely.

Run `node tools/take-pictures.js` from the root with the browser permission in [Delivery](DELIVERY.md). The capture machine needs Chrome, ffmpeg and cwebp. The versions are in `site/_tools/showcase/taken.json`. These tools are for maintainers. The app and site need no build step.

Use `--check` to retake in scratch space and compare every file. Use `--output` to refresh just the command excerpts, without Chrome. The login preview is taken on a Mac. To refresh the menu excerpt, build with `menubar/build.sh` and run `menubar/build/AgentTales.app/Contents/MacOS/AgentTales --list --demo` on a Mac. The tests check its names and count on other systems too.

The capture uses isolated homes and a fixed clock. It copies the demo’s marks, terrain, route film and off-route sound, makes WebP versions of the results and takes the route poster at 4.5 seconds. The other three films hold each real page state for three seconds. The link preview uses the approved Ridgeline page. The touch icon comes from `site/icon.svg`.

The [S3 inventory](../cards/S3-true-pictures-of-every-feature.md#notes) links each feature to its example. The directory reuses some tour pictures. New captures use full projects, including a temporary Kangentic board for Ridgeline with a local stand-in to receive answers and feedback.

See [S6’s measurements and comparisons](../cards/S6-bring-in-the-approved-landing-page.md) and the [trials for people](open.md). Zen and WebKit were exercised with simulated wheel events. A person still needs to try their own browsers, VoiceOver, a real trackpad and mouse, and the ten-second introduction.

## Launch checks

On 31 December 2026 all 13 GitHub links on the tour opened without signing in.

The approved GitHub launch uses `npx github:cdimartino/agenttales demo` and `npx github:cdimartino/agenttales`. Both ran in empty folders without the npm registry. Keep the short registry commands off the page until a published package passes the same checks.

## Not true yet

Don't mention a setting for code links or snippets until it exists.

## Demo decision

Decided yes, 30 December 2026. The owner chose Ridgeline, Stockwell and Switchover for both demos. S7 put them in `examples/`. To keep these pictures exactly as approved, `approved()` leaves out the later trail sounds, shelf labels and bank transfers. The demo therefore opens with two waiting, six being worked on and twenty finished. The approved tour still shows one, six and nineteen.

On 30 December 2026 the owner asked for a removal command. The only change to the approved tour in S7 is a paragraph in “What do I need, and how do I remove it?” explaining that Ctrl+C removes the demo and `agenttales demo --remove` clears leftovers.

## Wording for the owner at L1

The launch copy follows these six corrections. At the smallest snapping sizes the spacing tightens so all ten screens still fit, including each open answer.

| Where | Suggested wording | Why |
|---|---|---|
| Privacy and removal | Delete the AgentTales folder to clear its settings and saved results. See the [removal steps](guide/getting-started.md#remove-your-settings) for login, the command, browser data and shared looks. | “Forgotten everything” misses browser drafts, preferences, shared files and messages already sent. After npx alone, use `npx github:cdimartino/agenttales demo --remove`. |
| Boards | Task Master and GitHub show tasks, issues, pull requests and Projects. Reply in the tool itself. | Task Master supplies no card link. |
| Your projects | Run `npx github:cdimartino/agenttales`. In another terminal use `npx github:cdimartino/agenttales add` in the project folder for local boards, including your own file. Follow the GitHub guide for its special folder. | npx alone puts no permanent command on the path. An ordinary checkout won’t enable GitHub. Use npx for doctor too. |
| Questions and links | On Kangentic, reply to the agent. Check the receipt to see if the answer arrived or is waiting. Open a pull request when the board supplies its link. | Delivery can be held. Backlog.md and Beads save replies on the board. |
| Privacy and code | Only pressing a choice or sending a message writes back to the board. Sharing a look explicitly adds files to your project. Other accounts on the computer may have access. | A choice sends immediately. Local access has no sign-in. |
| Looks and tokens | AgentTales checks contrast and layout and repairs some problems. Your agent’s write-up uses its own session and the cost varies. | Checks cover particular cases. There’s no measured universal token allowance. |
