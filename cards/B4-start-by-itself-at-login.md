---
id: B4
title: Start by itself at login
release: 0.2
size: M
needs: F1
owns: src/login/, src/commands/login.js, docs/start-at-login.md, test/login.test.js
state: done
---
# B4 · Start by itself at login

A page that has to be started by hand is forgotten.

## Build

- `agenttales login on`, `off` and `status`: a launch agent on macOS, a systemd user service on Linux, and a start-up entry on Windows. No administrator rights.
- It says in full what it will write and where. `off` removes exactly that. It starts again after a crash but gives up if it keeps failing, and keeps a small log.
- It copes with Node or AgentTales moving, and says so in `agenttales doctor`.

## Done when

- On this Mac, on and off work and leave nothing behind, tried under another label and then removed
- The Linux and Windows files are checked by tests, and what wasn't tried on a real one is in `docs/open.md`
- A path with spaces, quotes or odd letters works

## Notes

### Decisions

Each system starts a keeper so that the same retry limit and log apply everywhere. This costs one extra idle Node process. If AgentTales already answers, the keeper waits and takes over when it stops. This lets someone close a terminal without losing their page.

### Evidence

- The three per-user startup files, previews, removal and repair are in `src/login/`. The command also contributes checks to `doctor`. The guide is [Start at login](../docs/start-at-login.md).
- The normal tests use scratch homes and stand-ins. They check the exact installation preview, repeat installation, failed loads, rollback, links, foreign files, permissions, process shutdown and the complete tree after removal. They parse the Linux and Windows quoting, run the script with `/bin/sh` and read the plist with `plutil`.
- A synthetic clock checked delays of 1, 5, 15 and 60 seconds and the ten-minute window. A child ignoring TERM stopped in about 3 seconds. Writing 320 long multibyte lines left two logs at most 256 KiB each.
- Failures seen before fixes included missing quoted arguments, a missed 30-second wait when another page appeared, no restart limit, missing doctor lines, a wrong exit code on repeated removal and lost files after a failed reinstall.
- Node 26 refused to load an ES module from a folder with a literal backslash on macOS. The trial kept the backslash in the home and script paths. The application path still held spaces, both quotes, accented letters, Japanese, shell punctuation and a percent sign.

### Mac trial, 29 December 2026

`AGENTTALES_TRY_LOGIN=1 node --test test/login.test.js` ran a made-up board on an OS-assigned port under `dev.agenttales.trial`. The page answered, came back after SIGKILL and started again after its Node link disappeared. Doctor reported the fallback. With the port blocked, five starts failed in 177.122 seconds, including the time to start Node under heavy load. The keeper exited and status named the port. Doctor spotted the moved application and another `on` repaired it.

Over one idle minute the keeper went from 56,880 to 55,184 KiB resident and used 0.03 seconds of CPU. The machine's one-minute load average exceeded 200 during startup. The trial now allows longer for slow starts. The production command still reports after 30 seconds if the page has yet to answer.

After `off` the page, login folder, plist and launchd job were gone. The before and after comparisons found zero trial differences. Other activity accounted for four unmatched LaunchAgents file rows and one label row. The disabled list matched. The trial used the implementation before the final log headers and reinstall guards, which were checked with stand-ins. The ordinary project check passed 53 tests and skipped only the opt-in trial.

Nobody tried this with the owner. A fresh Mac sign-in, the Login Items name, real Linux systemd and Windows Startup are in [open questions](../docs/open.md).

### For later cards

- B5 can use `agenttales login on` and `agenttales login status --json`. The fields are `on`, `state`, `url`, `label`, `files`, `log` and `problems` (each with `ok` and `say`).
- C1 can run the Linux and Windows checks on those systems.
- C3 can review the startup paths, marker checks and named removals. No keys go into startup files.
- C5 should add the command to the README and mention `login off` before deleting `~/.agenttales`.

### First review fixes, 29 December 2026

- The Linux stand-in used to accept a missing unit. Making it reject that case broke both repair and removal before the old keeper stopped. Both commands now show and temporarily restore the unit, reload systemd and disable the old service. The tests check the old keeper and its startup link are gone before replacement or removal.
- Four other tests first exposed a timeout on a reused Windows process ID, two uncaught errors while reading incomplete settings and a misleading second Linux diagnostic. Windows skips the wait for a keeper that has already stopped. Configuration errors are logged and retried within the crash limit. Doctor distinguishes giving up from being disabled.
- All 34 login tests passed with the Mac trial enabled. The revised keeper recovered after SIGKILL and a lost Node link, gave up after five failed starts in 103.187 seconds and ran from the moved application after repair. It used 0.02 seconds of CPU over an idle minute, with resident memory going from 61,168 to 58,384 KiB.
- After removal, LaunchAgents files and the disabled list matched exactly. There were 37 unrelated label differences and no trial differences. The ordinary check passed 59 tests with only the separate Mac trial skipped. No people, real Linux or Windows sessions, or fresh Mac sign-in were involved.

### Verification, 29 December 2026

Checked on dd31800 from a clean clone. All three *Done when* lines hold.

- `tools/check.sh` passed 59 tests and skipped only the Mac trial. That trial passed separately in 216 seconds with real launchd. The page came back after SIGKILL and after Node moved, gave up after five failed starts in 149 seconds, and was repaired after AgentTales moved. Afterwards there was no trial plist, label, disabled record or process, and `~/.agenttales` listed the same names as before.
- The rest used a scratch home and a stand-in `launchctl` that ran the real start script, keeper and page. The home, board and program paths held spaces, both quotes, `&`, `<`, `$`, `%`, backquotes, accents and Japanese, and the home a backslash. The preview wrote nothing and matched all three written files exactly. A board of 5,001 cards with markup in its names answered normally, on 127.0.0.1 only.
- `on` killed at four moments was repaired by another `on`. `off` run twice at once, and `off` when already off, ended cleanly. Bad ports, labels and extra words were refused. A packed copy installed from the tarball had the command.
- The Linux path ran end to end with a stand-in `systemctl`. `off` after the unit was deleted left the original tree and no page. Windows was checked only by its tests. No real systemd or Windows was used.

Two small things for later, neither breaking a *Done when* line:

- An empty `state.json` makes `status` and the login line in `doctor` say only that the file isn't valid JSON. `off` still works on a Mac. The keeper replaces the file whole, so this needs outside damage.
- Two first-time `on` commands started in the same instant can cancel out. One reports an error, the other says the page hasn't answered yet, and login ends cleanly off. Running `on` once more works. Seen with the stand-in, not with real launchd.
