---
id: C4
title: A package anybody can run
release: 0.3
size: M
needs: C1, C2, C3, S7
owns: package.json, .github/workflows/release.yml, .claude-plugin/, CHANGELOG.md, test/package.test.js, docs/plan.md, docs/open.md, docs/later.md, src/commands/open.js
state: done
---
# C4 · A package anybody can run

`npx agenttales` should simply work.

## Build

- Pack it, and run it from the package in a clean folder as `npx` would: every command, the demo and the skill. Only what's needed goes in.
- A release workflow that runs from a tag, tests, and publishes to npm with provenance and without a stored key. It must not be able to run before the owner sets it up.
- The Claude Code plugin installs from a local copy. Version numbers agree everywhere, checked by a test.

## Done when

- The package is under 6 MB with the demo, and holds no cards, site, tests or private files
- Every command works from the installed package on each Node of C1
- `private: true` stays until the last card, and nothing is published

## Notes

### Checked locally, 30 December 2026

The 0.1.0 tarball contains 107 files, 1,690,597 bytes packed and 2,105,494 unpacked. Both skills, their guides, plugin manifests and all three demo projects are inside. The file check compares paths with Git, limits what can ship and scans text for home paths. It found no cards, site, tests or private files. The static demo rebuilt unchanged.

From an empty folder, offline npx installed the tarball and ran the demo. The tests exercised all ten commands from that installation, including importing work, saving a picture and fetching a picture, film and sound. Login refused the temporary copy as expected. A global install in scratch previewed login without writing any startup files. No login item was started.

| Node | macOS arm64 | Debian 12 arm64, offline container |
|---|---|---|
| 22.15.0 | 11 passed | 10 passed, 1 skipped |
| 24.24.0 | 11 passed | 10 passed, 1 skipped |
| 26.15.1 | 11 passed | 10 passed, 1 skipped |

Only the Git check skipped in the exported Linux copy. The container needed an executable temporary cache and a scratch copy of Debian’s libatomic for Node 26. The installed demo showed all three projects in light and dark at 375 and 1280 pixels. The packaged `look check` found nothing to mend with muted Chrome on a made-up project.

The first Ctrl+C fix in `src/commands/open.js` kept listening while pictures were being copied. Sixteen trials missed what happened once copying had finished. Review found 3 leftovers in 133 settled npx runs. A second interrupt could still kill the demo while it deleted files, sometimes leaving an incomplete folder that `demo --remove` could no longer clear.

At `805d418` the demo keeps its handlers until exit. The regression waits for all three projects to finish collecting pictures, sends two SIGINTs 2 ms apart directly to the installed demo and requires a normal exit and an empty temporary folder four times. The old code died from SIGINT on the first run. The revised package passed on every system and Node in the table. In a separate macOS run on Node 24.24.0, all 40 direct trials with gaps of 1, 2, 3 or 5 ms and all 40 npx group interrupts exited with code 0 and left no demo folders.

Claude Code passed strict validation and installed the unpacked marketplace in an isolated home. It listed `make-a-look` and `show-what-shipped` at plugin version 0.1.0. The original plugin list stayed the same. The validator noted a missing directory icon and restrictions on `bin/` for claude.ai. Only local Claude Code installation was tried.

### Checks that caught mistakes

- The tests failed with a missing plugin, skill, examples or web folder, an extra command, cards, a stray untracked picture, a home path, a 1 MB limit and forced termination before cleanup. Removing the guides failed the contents check alone.
- Changing the npm, plugin or changelog version, duplicating the version in the marketplace, tagging the wrong version or tagging an unreleased heading failed. A matching tag with a dated heading passed in scratch.
- Actionlint 1.7.12 accepted the workflow and rejected a misspelled permission. Tests caught a missing owner check, a secret, a floating action version, missing identity permission, a missing test dependency and a reduced matrix.
- A dry run can succeed on a private package. With a made-up package and a loopback registry, npm refused the private copy with EPRIVATE and sent no upload. The control sent one. AgentTales still has `private: true`. No remote, push, tag or publication. The public registry returned 404.

Nobody tried it. Windows, a real GitHub run and installation from the public registry remain [open](../docs/open.md).

### For S4 and L1

S4 can take homepage, repository and bugs from `package.json` into the shared address list. Keep the checkout instructions until launch. Recheck [npm trust](https://docs.npmjs.com/cli/v11/commands/npm-trust/) and [trusted publishing](https://docs.npmjs.com/trusted-publishers/) at L1.

1. With the owner’s approval, make the repository public, restrict creation of version tags and protect the GitHub `npm` environment with owner review and a `v*` tag rule. Naming the environment alone does not protect it.
2. At L1 remove `private` and date the changelog. npm requires an existing package to configure trust. One untried option is for the owner to publish a first prerelease such as `0.1.0-rc.0` under `next` by hand, without workflow provenance, before the stable tag.
3. On npm trust `cdimartino/agenttales`, `release.yml`, environment `npm`, and allow direct `npm publish`. Complete the first trusted release within two days. Staging would add a separate npm approval.
4. Set the GitHub repository variable `NPM_RELEASES` to `on`, push the matching tag and review the tested commit. Check the provenance on npm and disallow token publishing. Delete the variable to stop future release jobs.

### Verified at 306a277

30 December 2026, from a clean clone, load 6 to 14. `tools/check.sh` passed: 702 passed, 24 skipped, none failed. `test/package.test.js` gave 11 passed and none skipped on each of 22.15.0, 24.24.0 and 26.15.1.

A second trial, written without the builder’s test, ran every command through offline `npx` from a folder with a space, an apostrophe and a dash in its name. It ran on macOS arm64 and in an offline Debian 13 arm64 container as an ordinary user, on all three Nodes.

- **Package:** 107 files, 1,690,597 bytes packed. No cards, site, tests, links, home paths or real project names. The only personal detail is the author’s name in the licence and plugin files.
- **Commands:** all ten worked in the six runs. The demo served every asset, seven pictures, the film and two sounds. With this Mac’s Chrome the packaged `look check` took its four pictures and named the one missing file.
- **Global install:** installed by root in the container, the demo ran for another user and left nothing.
- **Nothing published:** `npm publish` of the real package, in a container with no network and a stand-in registry, was refused with EPRIVATE and sent no upload. npm still answers 404. There is no remote.
- **Rules:** eight scratch copies. The control passed. A changed plugin version, changelog version or tag, `private: false`, a stray `.env`, shipped cards and a missing owner check each failed the right test. Actionlint accepts the workflow.
- **Plugin:** the unpacked copy passed strict validation and installed in an isolated Claude Code home with both skills at 0.1.0. The owner’s plugin lists did not change.
- **Ctrl+C:** 384 settled demos took two interrupts 1, 2, 3 or 5 ms apart on macOS and Debian. No folder was left. Two on Node 26.15.1 in Debian, both at 5 ms, ended by the signal and not with 0. None of the 96 at the test’s 2 ms did.
- **Rough handling:** two demos at once, a killed demo and its `--remove`, a hostile title, a folder that is another package, a broken board, a missing project and 50,000 cards (add and status took 1 to 1.7 seconds) all behaved.

Smaller faults, none made by this card:

- Ctrl+C while the demo is still copying its files, a fraction of a second after it starts, can leave a folder with no mark. `demo --remove` then leaves it alone. In 60 tries each at 60 to 300 ms, `main` left four such folders and this branch three.
- From a copy whose folders are read only, the demo stops with a file error and leaves a folder behind. An ordinary npm install is not like that. Some package managers are.
- On Debian, `npx` itself ends by SIGINT after Ctrl+C. The demo’s files are gone.

Not tried: Windows, a real GitHub run, the public registry.
