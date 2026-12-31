---
id: F3
title: Tests that know the sandbox
release: 0.3
size: S
needs: F1, C1, C2, S1, D1, B2, B6
owns: tools/look.js, tools/check.sh, site/_tools/browser.js, site/_tools/site.test.js, test/page.test.js, test/parts.test.js, test/platform.test.js, test/first-run.test.js, test/answers.test.js, test/shipped.test.js, docs/DELIVERY.md, AGENTS.md
state: done
---
# F3 · Tests that know the sandbox

Running the tests inside an agent's sandbox never makes the Mac say that Google Chrome quit unexpectedly.

On 29 and 30 December 2026 the owner got repeated popups. All 26 crash reports show Chrome aborting while it registered with macOS (`_RegisterApplication`), which Codex's sandbox blocks. Two merges did it, D1 at 23:21 and C1 at 00:44, by running `tools/check.sh` in the sandbox first. Both passed outside it. Every test that wants a page tried again, so one run gave many popups. No other card may start Chrome until this has landed.

## Build

- Before starting Chrome, the helpers find out whether this process may. If not, Chrome is not started at all.
- Tests that need a page then fail at once with one plain line that says why and what to do.
- If Chrome dies while starting for any other reason, the run does not try it again for every test.
- `docs/DELIVERY.md` tells agents to ask for leave the first time they run the checks, and not after a failure.
- Leave alone the owner's own Chrome and its profile, the settings of macOS, and every crash report.

## Done when

- In a sandbox Chrome is not started, not even once
- Page tests there fail with the line, and are never counted as passed or skipped
- One failed start ends the trying for the whole run
- In Codex's sandbox `tools/check.sh` ends quickly with that line, and no new `Google Chrome-*.ips` appears in `~/Library/Logs/DiagnosticReports`
- Outside it, every page test runs as before
- `docs/DELIVERY.md` says to ask for leave on the first run

## Notes

30 December 2026, macOS and Node 26.15.

- Both helpers check before looking for Chrome. Codex set `CODEX_SANDBOX=seatbelt`. Apple's app list also came back empty. Either signal stopped the launch. The site helper waits for a reply from Chrome before telling other workers it started.
- In the sandbox a recording stand-in saw zero starts across seven files. All 30 page cases failed with the instruction to run outside, none skipped. Another 15 tests failed because the sandbox blocks local ports. That restriction also hid the warning in three page setups until we checked before opening their servers.
- With no stand-in, all four tests in `test/page.test.js` failed with the warning in 97 ms. `tools/check.sh` stopped after checking the plan, exit 1 in 0.126 s. The same 26 Chrome report filenames were present more than a minute after all three trials.
- Six tests in three parallel files used to start a failing stand-in six times. Now they start it once, all six fail and none skip. A failure after a good start also stopped the next attempt. Workers share the result by runner process ID in the temporary directory. They wait up to 45 seconds and clean up records over an hour old.
- Outside the sandbox, `tools/check.sh` passed. All 429 results at `52a6952` matched, plus five new passes, for 416 passes and the same 18 opt-in skips. No page test skipped for lack of Chrome. The demo produced 16 pictures. I checked the home page in light and dark at 375 and 1280 pixels.
- A fresh agent reading only the two guides said to ask before the first check, including after a hand rebase, and stop short of landing if refused. B1 and D2 started on older branches and need the new helpers when they rebase.
- Nobody watched for popups. We counted reports and recorded launches. We did not try a Mac without a desktop session, including over SSH or on hosted runners. An empty app list there would also stop the checks.

### Verification, 30 December 2026: every line holds

Run from a clean clone of `42360c7`. Node 26.15.0, codex-cli 0.180.0, load 19 to 26.

- **In Codex's sandbox**, real Chrome setting: `tools/check.sh` stopped with the line in 0.18 s, exit 1. The whole suite with a recording stand-in: zero starts, 30 failures with the line, 18 opt-in skips, none of them page tests. The same stand-in outside recorded its start, so it does record.
- **Which tests need a page** was found separately, by giving the seven page files a Chrome that dies. The same 30 failed, plus one subtest inside one of them. That run started Chrome once.
- **Outside**: `tools/check.sh` passed, 416 passes and 18 skips. All 143 passes in the seven files on `main` are among them. `tools/look.js` made its 16 pictures. 13 were identical to `main`'s to the byte and the other three looked the same.
- **Other sandboxes**, without Codex's variable: two hand-made ones that block the app service were both caught with zero starts. So was Codex's read-only one.
- **Odd cases**: 300 tests in 60 files started a dying Chrome once. A Chrome that worked once and then died was started four times over six files, since files already running can overlap. A leftover record under a reused process id refused to start Chrome. A record that was a link to another file left that file untouched.
- **Reports**: the same 26 `Google Chrome-*` names before and after everything.

Small things, none of which start Chrome wrongly:

- If the first test process is killed before it reports, each later test waits the full 45 seconds in turn. Seen with the wait cut to 3 seconds: four tests took 13.5.
- A sandbox that allows the app service but forbids running `lsappinfo` is not noticed. A failed start is then still tried only once.
- Ctrl-C leaves no Chrome running. Interrupting only the test runner's own process does, and did on `main` too.

Not tried: watching the screen for popups, and a Mac with no desktop session.
