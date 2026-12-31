---
id: S4
title: Everything links to everything
release: 0.3
size: M
needs: S3, C4, S5
owns: links.json, tools/links.js, tools/site.js, tools/build-demo.js, tools/check-domains.js, .github/workflows/site.yml, .github/ISSUE_TEMPLATE/, docs/launch.md, docs/open.md, docs/later.md, docs/plan.md, docs/guide/, docs/DELIVERY.md, README.md, SECURITY.md, CONTRIBUTING.md, CHANGELOG.md, package.json, menubar/README.md, src/boards/backlog.js, site/, test/links.test.js, test/launch.test.js, test/guide.test.js, test/package.test.js
state: done
---
# S4 · Everything links to everything

Somebody who lands anywhere should reach the rest in one step.

## Build

- `links.json` holds every public address once: agenttales.dev, the GitHub repository, npm, releases, issues, discussions and guides. Until the owner says otherwise, take the repository as github.com/cdimartino/agenttales. `tools/links.js` writes them where they're used, and checks that nothing else spells one out.
- The site links to GitHub, npm, the guides, releases, issues, security and licence. The README links to the site, the live demo and each guide. `package.json` has homepage, repository and bugs. Each board's page links to that tool's own site. The text and topics for GitHub's About box are in docs/launch.md.
- A workflow that puts `site/` on GitHub Pages at agenttales.dev, with the certificate GitHub gives. The names and their DNS are S5's: link to docs/domains.md and don't repeat it. Issue templates for a bug, a new board and an idea.
- docs/launch.md: each step the owner takes, the domains among them, in order, with links, what it costs and how to undo it.

Keep the approved S6 front page intact. Only head data and existing data-link values may change. GitHub ignores site/CNAME for Actions deployments, so set the name in Pages settings as described in docs/domains.md.

## Done when

- Changing one address in `links.json` and running the tool changes it everywhere, checked by a test
- Every link inside the repository works. Those that can't work before launch are listed in docs/launch.md
- The site works both at agenttales.dev and under a folder, as GitHub Pages shows it before the name is connected
- Page titles, descriptions, sitemap and share picture are right, checked by a script

## Notes

30 December 2026. Moved the site’s address list to [links.json](../links.json). Run `node tools/links.js` to write named addresses and `node tools/links.js --check` to find drift, stray addresses, unused entries and broken local targets. The [launch checklist](../docs/launch.md) lists what waits for publication.

- **One change.** Scratch copies changed the repository and owner, the owner alone, npm, Beads and the site. Each check caught stale data, a second write changed nothing and no old public address remained in the managed files. A domain change correctly leaves one instruction to revisit the separate domain setup. The tool leaves the infrastructure alone.
- **Links.** Checked relative links and fragments across 66 tracked Markdown files. Of 47 distinct outside destinations in the documentation and site, 43 returned success, including four AWS console entry pages whose signed-in views were untested. Two GitHub pages led to sign-in and two Spaceship pages returned 403. No 404 or 410. The online checker distinguishes missing addresses from refusals and timeouts.
- **Pages.** The staged site held 154 files without the tools. Muted Chrome followed home → Features → Demo → Ridgeline → home at both `/` and `/agenttales/`. A deliberately rooted demo link worked at the root and failed under the folder. Inspected the Features links at 375 and 1280 pixels in light and dark, also at 200% text. No horizontal overflow. The approved front page gained one canonical link in its head.
- **Page data.** `node tools/site.js` checked six distinct titles and descriptions, canonical and share tags, the 1200 × 630 PNG, sitemap, robots and local assets. The demo matched a fresh build. Actionlint 1.7.12 accepted the workflow and rejected an invalid permission. All four issue files passed SchemaStore validation in scratch. Tests caught 16 deliberate changes across workflow, forms, launch steps and visible links.
- **Launch.** A fresh agent read the checklist and caught that the stable README needs preparing before npm packs it. Clarified the fresh history, issue chooser and isolated first run too. Nobody followed it in person. Nothing was published or connected. L1 must recheck prices, account and history, name availability, the release and Pages permissions, provider access, issue forms, previews, HTTPS and public destinations with `node tools/links.js --online`. See [open questions](../docs/open.md).

### Verification on 30 December 2026

At `2391bfe`, in a clean clone. **Failed on one thing**, the first *Done when* line for one likely account name.

- **Fault. The account `agenttales` cannot be chosen.** Set `github` in links.json to `https://github.com/agenttales/agenttales` and run `node tools/links.js`. Expected 11 files rewritten, as for other names. It exits 1 with 718 “stray address or owner” lines and writes nothing. Four of the seven tests in test/links.test.js then fail, so `tools/check.sh` can't pass and the Site workflow would stop at `--check`. `strays()` treats the owner's name as a forbidden word anywhere, ignoring case, and here it is also the product and command name. `chris` fails the same way with 8 lines, on the author's name and the licence. GitHub answered 404 for that account name, so it may be free. L1 asks the owner whose account to use, and step 1 of docs/launch.md sends him to this field. Any mend needs a test with this account name, and must still catch a real stray such as `github.com/OWNER` or `OWNER.github.io`.
- **One change otherwise.** `cdimartino-dev`, `tales` and `somebody-else` as owner, npm, the guides and Kangentic each settled in one run and left no old address outside the cards. A new site address left only the message about docs/domains.md. The bare domain in docs/plan.md stays, by design.
- **Links.** A separate checker found 572 local links and none broken. Of 53 outside addresses not ours, 51 answered 200, two of them by leading to GitHub's sign-in, and two Spaceship pages refused with 403. Our own GitHub addresses answered 404, npm 403, and the site did not answer. All are in the launch table.
- **Both places.** Served the 154 staged files at `/`, and at `/agenttales/` with everything outside it missing. Followed home → Features → Demo → a project → home in both by clicking. No 404, no broken picture, no console message. All four films played. No overflow at 375. Dark was seen live, light only in the builder's pictures.
- **Page data.** Six titles, descriptions, canonical and share addresses, the sitemap, robots and the 1200 × 630 picture are right, and the picture's description fits it. The four action pins match their tags at GitHub. Actionlint 1.7.12 passed.
- **Suite.** `tools/check.sh` passed with 738 tests, 714 passed, 24 skipped. The review's 1476 is exactly double, probably from a second copy in scratch. It passed again with the same counts in a fresh one-commit history made as launch step 2 says. The packed package started empty and stopped cleanly.
- **Tried to break it.** Bad schemes, quotes, line breaks and placeholders are refused before anything is written. Odd file names, linked files, hidden files, Windows line ends and 5,000 more documents were handled. Eight runs at once, six times, all agreed. Of 268 runs killed, none was caught half written and all settled on the next run.
- **Small, no need to come back for.** A number or null in links.json gives a raw JavaScript message. `tools/site.js` prints a stack trace when it refuses, and stages any ordinary file left in `site/`, such as a stray note.
- **Not tried.** Anything on GitHub or npm itself, and nobody has followed the launch guide in person.

### After verification · 30 December 2026

Fixed the account-name failure in `4a0131c`. The checker mistook ordinary product names, commands and author credits for hardcoded logins. It now checks GitHub and Pages addresses, SSH paths, mentions, owner settings and standalone logins outside fenced Markdown examples. Both new regression tests failed before the fix. They now accept the overlapping names and catch five deliberately hardcoded references apiece.

In a scratch export I changed only the GitHub address for each of `agenttales`, `chris` and `agenttales-dev`. Each run updated 11 files and a second run wrote nothing. The link and site checks and all 40 link, launch and domain tests passed for each account. The independent check found 572 local links and no broken targets. The configured owner and site files are unchanged. No accounts were claimed, nothing was published and nobody tried the live launch.

### Second verification on 30 December 2026

At `520d855`, in a clean clone. **Every *Done when* line holds**, and the earlier fault is gone.

- **One change.** Changed only `github` to ten other accounts or repository names, among them `agenttales`, `AgentTales`, `chris` and `agenttales-dev`. Each wrote 11 files in one run, a second run wrote nothing, and `--check` and `tools/site.js` passed. The old address stayed only in two cards. npm, Beads and the guides behaved the same. A new site address left only the message about docs/domains.md. The link, launch and domain tests passed with the account `agenttales`. Putting the old whole-word rule back made both new tests fail.
- **Links.** A separate checker read 543 local links in Markdown and pages. Five looked broken and are not: one is served by the app and four are in the share picture's template. Of 79 outside addresses, 51 answered 200, two of them by leading to GitHub's sign-in. Two Spaceship pages refused with 403. The other 26 are ours, all waiting for launch and all in docs/launch.md.
- **Both places.** Served the 154 staged files at `/` and at `/agenttales/`. Clicked home → Features → Demo → a project → home, at 1280 wide under the folder and 375 at the root. No 404, broken picture, sideways scroll or console message. The four films played. Seen live in dark only.
- **Page data.** Six titles, descriptions, canonical and share addresses, the sitemap, robots and the 1200 × 630 picture are right. The demo matched a fresh build. The action pins match their tags and actionlint 1.7.12 passed.
- **Suite.** `tools/check.sh` passed. 740 tests, 716 passed, 24 skipped.
- **Tried to break it.** Bad schemes, quotes, line breaks, extra path parts and a login in an address were refused with nothing written. An odd file name, a linked file and 5,000 more documents were handled, the last in 1.2 seconds. Eight runs at once, four times, all agreed. Of 80 runs told to die early, 20 were killed. None left an empty file and all settled on the next run.
- **Small, no need to come back for.** The narrower check lets three spellings of a hardcoded account through: `OWNER/REPO` alone, `raw.githubusercontent.com/OWNER` and `api.github.com/repos/OWNER`. None is in the tree. The account `kangentic` is still refused, on a comment in src/boards/kangentic.js. It isn't a likely choice.
- **Not tried.** Anything on GitHub or npm itself, and nobody has followed the launch guide in person.
