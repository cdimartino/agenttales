---
id: F1
title: The page in parts, checked in a real browser
release: 0.2
size: M
needs: 
owns: web/, src/server.js, src/cli.js, src/commands/, src/watch.js, test/, tools/look.js
state: done
---
# F1 · The page in parts, checked in a real browser

Nearly every later card changes the page, the server or the commands. Today each of those is one dense file, and nothing tests what a browser shows.

## Build

- Split `web/app.js` into small ES modules, one folder for each part of the page (`web/ask/`, `web/shipped/`, `web/empty/` and so on). Split the commands in `src/cli.js` into one file each in `src/commands/`, found by name. Change nothing a person sees.
- `tools/look.js`: opens a page of the demo in headless Chrome and saves pictures of it light, dark, wide (1280) and narrow (375). Use Chrome's own remote control and Node's built-in WebSocket. Add no dependency. Say plainly when Chrome isn't there.
- In `test/page.test.js`, check that the demo loads without console errors, updates by itself and fits at 375. Check typed words on the tests’ made-up Kangentic board because the demo takes no answers.
- Keep each part’s styles in its own folder.
- Let a part supply project fields from a server-only `data.js`.
- Let a command add lines to `doctor` with `check()`.
- Find every demo board under `examples/`, including nested folders.

## Done when

- The old tests pass without being weakened, and `--help` and every command print what they did before
- Pictures from before and after the split match in all four views
- Each new browser test has been seen to fail when what it guards is broken
- Two cards can add a command, or a part of the page, without touching the same file

## Notes

Seven commands and nine page parts are found by name. A test added a command and a styled section with its own data to a temporary copy using only new files. Chrome showed the section in order. The server refused private data modules, unexpected paths and an unrelated Host.

- B1 can export `page(project, board)` from `web/looks/data.js` and return extra fields for that project.
- B4 can export `check()` from `src/commands/login.js` and return a list of `{ ok, say }` results.
- F2 can put `agenttales.json` at any depth in `examples/`. Each gets its own temporary folder, even when names repeat.

Compared with `fc4bdbc` on this Mac using Node 26.15 and muted Chrome. All 34 command cases matched on output and exit code after allowing for ports and timestamps. The invalid command `constructor` used to give a stack trace. It now gets the usual unknown-command message. The original test files are unchanged. The full check took about 16 seconds with 26 tests, up from 4.5 seconds with 17.

Inspected both demo pages in light and dark at 1280 and 375. All eight PNG pairs matched byte for byte after splitting scripts, after separating styles and at the end. The body HTML matched in 13 states after removing the script tag, including both empty states, forms, read-only mode, each filter, the first, middle and last dialog entries and a finished map cell.

### What made the new tests fail

Tried the page faults on disposable copies before and after splitting the scripts. The missing resource was a fetch before the split and a module import afterwards.

| Deliberate fault | Observed failure |
|---|---|
| Log an error, read from undefined, or request a missing script | Console contained `x`, the old page said “Updating has stopped” and the new one logged the TypeError, or Chrome reported 404 |
| Remove either polling timer | Timed out waiting for the new score, map cell and gallery entry |
| Remove the typing guard | Focus lost and selection moved from 5 to 0 |
| Leave out the stored draft | Empty string after reload instead of the two typed lines |
| Force 420px on a group or dialog heading | Page 442 instead of 375, dialog content 452 instead of 351 |
| Skip the new command, remove help, or ignore conflicting options | Unknown option, missing help for status, or exit 0 instead of 1 |
| Leave out the doctor check, part import or render call | Missing check lines, missing import, or undefined instead of “Waves has 0” in Chrome |
| Serve the data module | HTTP 200 instead of 404 |
| Keep the old demo command | Found 0 of 3 added projects |

Repeated captures first differed in the thumbnails. Software rendering made them identical. A Chrome helper kept stderr open after a timeout. Closing the pipes on browser exit let all three timeout checks finish unaided. A missing Chrome gave an installation hint and exit 1. An executable that failed to start gave a separate error.

No people tried this. Only made-up boards were used. No answer was sent to a real board. Windows, Linux and other Node versions were not tried.

### Verification, 29 December 2026

Run on a clean clone of `de99256`, beside a clone of `fc4bdbc`.

- `tools/check.sh` passed: 26 tests, none skipped, 18 seconds at a load of about 80. It passed again after merging `main` at `6a93af6`, which had no conflicts. The three original test files are unchanged.
- 70 command runs in both copies: 67 gave the same output and exit code. The other three, `constructor`, `toString` and `__proto__`, used to crash or say “run is not a function”. They now get the usual unknown-command message.
- All eight pairs of pictures were taken again and matched byte for byte. All eight were looked at.
- 14 deliberate faults, each in its own copy, all failed the test meant to catch them. An unbroken control passed.
- Two branches from this commit each added a command, a doctor check and a styled section with data. They merged without a conflict and all of it worked. A copy unpacked from `npm pack` ran the demo.
- Markup in titles, names, groups and ids stayed text. The pages for it, for 6,000 cards and for an empty board had the same HTML as before in eight states each.
- One answer pressed twice in the page reached a stand-in once. The page said so when the server stopped, and recovered when it returned. Both the same as before.

Small things left as they are:

- Stopping `tools/look.js` with SIGTERM leaves Chrome, sometimes the demo, and their temporary folders behind. Ctrl+C cleans up.
- An address ending in a broken escape such as `#%` shows “Reading your boards…” until the next update, about 4 seconds. It used to show “Updating has stopped”.
- A single word of 400 letters in a title scrolls the page sideways at 375. It did before the split too, and the demo has none.
