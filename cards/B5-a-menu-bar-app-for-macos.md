---
id: B5
title: A menu bar app for macOS
release: 0.2
size: M
needs: B4
owns: menubar/
state: done
---
# B5 · A menu bar app for macOS

The owner's menu bar app shows which projects need him. It only knows his own pages.

## Build

- A small Swift and AppKit app that reads the running page’s summary, runs `agenttales status --json` when the page is down, and lists every project: what needs you first, then what's under way. Picking one opens its page.
- **No browser in sight.** Pages open in the app's own window, drawn by WebKit, with no address bar, tabs or title bar: the page runs to the top edge, under the window's buttons. Links to other places open in the usual browser. Each window keeps its place and size. A page that isn't running yet says so and comes up by itself. The owner asked for this, and his own app does it.
- An existing menu app of the owner's is a good start: read it, and don't change it.
- It starts AgentTales if it isn't running, updates by itself, and can open at login.
- A build script that needs only Apple's command line tools. Signing needs a paid account, so leave it unsigned and say what that means.

## Done when

- It builds from a clean copy with one command and shows the demo's projects
- Its count agrees with the page within ten seconds of a change
- Links out, back, copy and paste, film, sending an answer to a stand-in, and closing and opening again all work in the window, checked by a script
- It works with VoiceOver and in dark mode, and with no window open it and its WebKit helpers together use under 60 MB and almost no processor time

## Notes


### Execution, 29 December 2026

- [Build and try the menu](../menubar/README.md). A clean local clone in a folder with spaces, both quotes, an ampersand and an accent built with `DEVELOPER_DIR=/Library/Developer/CommandLineTools menubar/build.sh`. The local signature verified, Git stayed clean and `--list --demo` showed all three projects and two waiting cards. A scratch install replaced only the running test copy and stopped its demo. The final open was intercepted. Nothing was installed for the owner.
- Polling the running page avoids starting Node for every update. Five changes reached the menu and the live Chrome headline in 3.61/4.00, 3.15/3.15, 2.29/1.86, 4.09/3.27 and 3.00/5.83 seconds respectively. The native menu labels agreed with the demo. The checks covered starting a missing page, leaving a running page alone, a 12-second restart gap, TERM and a busy port with five failures.
- The WebKit script pressed links and Back, recorded browser destinations, played a muted film for over a second, copied and pasted through Edit and sent exactly one answer to a stand-in. It reopened with the draft and restored the frame again after relaunch. AppKit’s named frames alone moved an inactive window across displays. Saving desktop coordinates alongside the named frame fixed it.
- Looked at the demo in light and dark at 390 and 1000 points. The narrow All projects link cleared the drag strip. The script checked accessibility labels and the check bundle enabled and removed its own login item.
- With a load average around 40, the optimized check app was 19 MB fresh. Twenty seconds after two pages closed it used 32 MB, WebKit GPU 15 MB and networking 5,184 KB, about 52.1 MB together. Both page processes exited. The app used 0.01 CPU seconds in the next minute. The demo Node server was another 28 MB, separate from the menu. The regular app measured 18–19 MB before opening a window.
- An early test ran the incomplete launcher before it understood `--demo`. It read the default page’s summary once. The demo now bypasses normal address lookup and the test sets an isolated fallback port. No answer went to a real board.
- No person tried VoiceOver, signing back in, a week with the menu or opening a transferred build. See [open questions](../docs/open.md).

### For later cards

- C1 can run the opt-in checks on a Mac with a window server. C3 can review the port check and external link handling. Only the web page handles answer keys.
- C4 can decide whether to include the app sources in the npm package. C5 can link the build guide from the main README.
- S3 can use `--demo`, `--url` and the window script’s snapshots. G1 should check the port and login settings before switching over.

### First review fixes, 29 December 2026

- Reproduced two moves to the wrong display when a window extended 120 points past the right edge or 100 past the bottom. The old check for a fully visible window was too strict. A reachable part of the drag strip now suffices. Both positions held on both displays. A new window for the project list now has the title “All projects”.
- With no launcher the menu missed a late server entirely. It now keeps checking every four seconds and found the test server in 4.38 seconds. A second test first timed out, then confirmed that an explicit port starts alongside a login service on another port. The build uses the login service’s Node path selection. A temporary fnm link no longer ended up in the app.
- Brought b21f0de into the task branch. The old window test failed because the updated page clears the temporary status on redraw. The check now presses the typed answer’s Send button and confirms the exact pasted words in the receipt and one call to the stand-in.
- Both opt-in files and the shared data test passed, 15 checks in all. The separate login trial passed in the original execution and was not repeated. Five menu/page update pairs took 3.82/3.98, 3.38/3.15, 2.29/1.63, 4.10/3.11 and 3.01/5.57 seconds. Inspected the new light and dark WebKit snapshots at 390 and 1000 points.
- A clean clone built with Command Line Tools, verified its signature, stayed clean and listed all three demo projects. To reproduce the idle check, run `menubar/build.sh --check-optimized`, then `node menubar/idle.js` with the spare display named in `AGENTTALES_SCREEN`. At a load average of 70–91 the check app measured 20 MB fresh. After closing two pages it used 32 MB plus 15 MB for WebKit GPU and 5,329 KB for networking, 52.2 MB together. Both page processes exited. The app used 0.02 CPU seconds in a minute. The separate demo server used 28 MB. No people tried the outstanding checks.

### Verification, 29 December 2026: every line holds at 7f0bb5b

Load average was 100–230 throughout, so the times are pessimistic. Everything ran from a clean clone in a folder with a space in its name.

- `tools/check.sh`: 167 passed, 16 skipped. `menubar/build.sh` built with only the Command Line Tools in 95 seconds. The signature verified, Git stayed clean, and `--list --demo` gave three projects and a count of 2. Both opt-in files: 14 passed. The login trial was skipped, so Open at login rests on the execution run.
- Five changes, menu/page in seconds: 2.2/4.0, 6.2/3.2, 6.7/2.9, 4.1/3.9 and 2.7/2.4.
- `idle.js`: 21 MB fresh and 53.2 MB with helpers after closing two pages, 0.16 CPU seconds in the next minute. A harder trial opened three pages, played a film for four seconds and used the shipped app's Dock policy and website store: 55.5 MB (app 34, GPU 16, networking 5.5) and 0.01 CPU seconds in half a minute. The shipped app used 18 MB before opening a window. So expect 51–56 MB after closing. There is little room under 60.
- A separate window driver, built from the app's sources, photographed the real window and the open menu in light and dark. The page runs to the top edge under the window buttons. A picture opened in its own window. Page scripts, forms and frames couldn't reach another site or open the browser. The page came back after its process was killed. With the server down, a pressed link showed “AgentTales is starting…”, and the page returned by itself once the server was back.
- Hostile input: 999 projects with a right-to-left override, markup, control characters and very long text gave the right count in half a second. A thousand rows made a menu in 7 ms. After cut-off JSON, a wrong shape, a redirect or a reply that never came, the menu kept the last count and recovered. A broken settings file was named in the menu.
- Two menus started together shared one server. After its owner quit, the other started a new one in 35 seconds. Two builds at once, an install over a running copy and a build stopped half way each left a valid app.

Small limits, none of which blocks the card:

- If `agenttales status --json` never returns, the menu doesn't look at the page again until it does. It took under a second for 671 cards here, so this needs a broken launcher. A time limit on that command would settle it.
- Killing the menu outright leaves the server it started running. The next menu uses it but won't stop it.
- VoiceOver, signing back in, a week of use and another Mac are still untried by a person, as [open questions](../docs/open.md) says. This check read the labels only.
