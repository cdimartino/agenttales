# Open AgentTales to the public

[0. Protect the names](#0--protect-the-names) · [1. Decide](#1--decide) · [2. Repository](#2--repository) · [3. Settings](#3--settings) · [4. npm](#4--npm) · [5. Site](#5--site) · [6. Domains](#6--domains) · [7. Check](#7--check)

**Live on 1 January 2027.** [The site][home], [public repository][github] and `npx github:cdimartino/agenttales` are available. The www name on .dev redirects over HTTPS. Both .org redirects are paused for L3 and .cc stays at Spaceship for L2. Step 4, the npm release, is deferred.

For the live service, start at [Check](#7--check). The earlier steps record the launch sequence. The owner approves public changes, signs in, accepts terms and pays. Stop at the last successful step if a check fails. Recheck prices and provider instructions before changes. Costs below are in US dollars, checked 30 December 2026.

## 0 · Protect the names

**Where** [Domain guide, step 0](domains.md#0--make-the-names-safe-now).

**Do** Check all three names now. Follow that step for any unsafe delegation.

**See** Confirm the provider there and repeat the public check.

**Cost** No new hosting service. Keep paying the registrar for renewals.

**Undo** Keep the safe settings until the planned delegation. Never restore refusing servers.

## 1 · Decide

**Where** Read the [G2 findings and owner choices](gates/0.3.md#what-l1-asks-the-owner) and the [monthly budget](domains.md#monthly-cost).

**Do** Record the owner’s choice of GitHub account, reviewed history or a fresh start, and permission for the monthly bill. Prefer a fresh public history if earlier commits contain private work. Check the release tree, including pictures, author emails and hidden files, even with a fresh start. Confirm the package name is still available on npm. If anyone else owns it, stop and choose a name with the owner before publishing.

While signed in, check that the intended owner has no repository called `agenttales`, including private ones. If taken, keep it private and repeat this step with another approved account. For another account, change `github` in [links.json](../links.json). From the repository root run `node tools/links.js`, `node tools/build-demo.js`, `node tools/links.js --check`, `node tools/site.js` and [the full checks](DELIVERY.md#working-with-nobody-watching). Review and commit the results.

After approval, [prepare the accounts](domains.md#1--prepare-the-accounts) and start [steps 2–5](domains.md#2--get-the-ownership-code) of the domain guide. The owner handles Spaceship. After confirmed removal allow 30 minutes for .dev and 1 hour for .org. Keep .cc at Spaceship for L2 and its separate 24-hour wait. Test privately while preparing .dev and .org. Finish verification before opening the repository. Leave the site addresses unpublished.

**See** The links below show the chosen account. The checks pass on the approved copy.

**Cost** $0 to review.

**Undo** Discard the unpublished copy or revert its address change.

## 2 · Repository

**Where** [Create a GitHub repository](https://github.com/new) under the chosen account. Use [GitHub Free](https://github.com/pricing).

**Do** Create an empty private repository called `agenttales`, without a README or licence. Check its address against [the intended repository][github]. Before the first push, check [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) with the owner. Require enough included credit and a hard stop on paid usage. Leave both publishing variables unset.

For a fresh start, run this in the reviewed checkout on the Mac. The archive omits the local Kangentic board, whose columns can start agents automatically. The new repository ignores that file. Keep the cards and delivery guide for the plan checks.

```sh
set -o pipefail &&
public="$(mktemp -d "$HOME/agenttales-public.XXXXXX")" &&
git archive HEAD -- . ':!kangentic.json' | tar -x -C "$public" &&
cd "${public:?}" &&
git init -b main
```

Keep approval quotes in a final `## Owner approvals` section of the private L1 card. Both exports include the card. Strip that section from the public copy before staging, even when refreshing it. Review the remaining notes for private details.

Stop on any error and confirm `pwd` shows the new folder. Copy your private commit address from [GitHub email settings](https://github.com/settings/emails) after enabling email privacy. Run these lines separately. Use the name you want on public commits.

```sh
git config --local user.name 'YOUR PUBLIC NAME'
git config --local user.email 'PASTE YOUR NOREPLY ADDRESS'
sed -i '' '/^## Owner approvals$/,$d' cards/L1-go-public.md &&
git add .
git diff --cached --stat
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

Check both identities and confirm the board file is absent before `git commit -m "Open AgentTales"`. Keep developing in the original private repository. Its board and the service on port 4870 follow its own main after local review and merge. If keeping history instead, use only separately cleaned and reviewed history, including metadata and the board file.

Run `tools/check.sh` in the public copy. Check `git log -1 main` against the intended commit. For HTTPS the owner can run `gh auth refresh -h github.com -s workflow` and use GitHub CLI credentials for Git. For SSH the owner authorizes the key. In the new folder use `git remote add origin URL` with the matching address from GitHub, then verify `git remote -v`. Use `git push --no-follow-tags origin main` for this and later main pushes. Keep local branches and unrelated tags private.

**Later snapshots** Bring any accepted GitHub changes back to the private source first or the next export will erase them. Confirm the public folder is clean, on main and up to date with its remote. Check the path, origin and last exported commit. From the reviewed private checkout set `public` to the absolute path of that separate folder. Only there, clear the tracked files and replace them with the reviewed snapshot.

```sh
set -o pipefail &&
test -d "${public:?}/.git" &&
test "$(git -C "$public" branch --show-current)" = main &&
test ! -e "$public/kangentic.json" &&
changes=$(git -C "$public" status --porcelain) &&
test -z "$changes" &&
git -C "$public" rm -r -- . &&
git archive HEAD -- . ':!kangentic.json' | tar -x -C "$public" &&
sed -i '' '/^## Owner approvals$/,$d' "$public/cards/L1-go-public.md" &&
git -C "$public" add -A &&
git -C "$public" diff --cached --stat
```

Stop on error. Review the full staged diff, both identities and the exclusions again, run the checks there, commit and push only the reviewed changes.

For diagnostics only, include `[skip ci]` in the private snapshot commit message. In Actions → Try one test, choose the system and Node version and enter a test file and optional name pattern. Then run Test manually on the same commit for the full check.

**See** Under Actions, Test must pass on every system and Site should be skipped. Review the logs for private data too. Once domain verification also passes, make it public in Settings → General → Danger Zone with the owner’s approval. Check the README and history signed out.

**Cost** On GitHub Free a private run uses up to [$2.73 of included credit](https://docs.github.com/en/billing/reference/actions-runner-pricing) at the nine jobs’ 15-minute limits. Each Windows version of Node runs in two parts. Manual diagnostics use the same allowance. Stop if the allowance runs out. Public standard runners are free.

**Undo** In Settings → General → Danger Zone, make it private or delete it. If already launched, reverse steps 6 and 5 first. Other people may keep copies.

## 3 · Settings

**Where** [Repository][github] → Settings. See [tag rules](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) and [deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).

**Do** Once public, enable Issues and Discussions in General. In Settings → Advanced Security → [Private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository), choose Enable with the owner’s approval. Add [About](#for-githubs-about-box) after step 6. In Rules → Rulesets create an active tag rule for `v*` restricting creation, updates and deletions. Give bypass only to the release administrator.

In Environments create `npm`. Require owner review, allow only selected **tags** matching `v*`, and disallow bypass of protection rules. If the owner also pushes the tag, leave self-review allowed or arrange a second authorized reviewer. In Settings → Secrets and variables → Actions → Variables, keep both publishing variables unset for now.

**See** Open [Discussions][discussions] and have a signed-in non-maintainer check the [private form][report] without submitting it. Check both protections are active.

**Cost** $0 on the public repository.

**Undo** Turn off publishing first. Remove the rules and environment, restore About and disable the features. Keep a private reporting route available while people use the package.

## 4 · npm

**Current launch.** Run directly from the public GitHub repository with Node 22.15 or later and Git. Verify the reviewed public commit and hosted checks. Skip the registry instructions below and go to step 5. Leave `NPM_RELEASES` unset. No registry account, package, tag or trusted publisher is needed for this route. The command follows the public default branch, so review each change before pushing.

### Later npm publication

**Where** [Publish a public package](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) and [set up trusted publishing](https://docs.npmjs.com/trusted-publishers/). Use the approved public copy.

**Do** Enable two-factor authentication on the owner’s npm account. Use Node 24 with npm 11.5.1 or later. Check `npm login` and `npm whoami`. The first publication reserves the name and is public, even under a preview tag.

1. Prepare a prerelease such as `0.1.0-rc.0`. Remove the `private` field in package.json. Match the version in package.json, .claude-plugin/plugin.json and the first [changelog](../CHANGELOG.md) heading. Use the actual release date after a comma, for example `## 0.1.0-rc.0, 30 December 2026`. Run `tools/check.sh`, inspect `npm pack --dry-run` and commit. Push the reviewed main branch. The owner publishes once by hand with `npm publish --tag next --access public`. This first upload lacks workflow provenance. Check `npm view agenttales@next version`. From an empty folder with a fresh cache, try `npx agenttales@next demo`, then the plain commands in step 5 and check the plain install resolves. If any plain command fails, keep the checkout instructions public, hold the new instructions and Features changes until the stable package works, then publish those edits on main.
2. Restore the intended stable version in both manifests and add its dated changelog heading. Update the [README](../README.md) and [first guide](guide/getting-started.md) with the commands for the upcoming stable version and update [their command tests](../test/guide.test.js). Show `npx agenttales demo` and `npx agenttales` for one-off use and `npm install -g agenttales` before using the bare command. Test those examples against the local tarball as [the package tests](../test/package.test.js) do, so checks need no published package. Keep the checkout option until the stable version is live. npm packs the README at publication.
3. Update [site/features.html](../site/features.html). Once registry commands work, switch the GitHub commands and the working `#npm` example to the tested registry commands. Restore the npm links in the README and Features. Expect 56 working entries and one coming if only npm changed. Check [the inventory tests](../site/_tools/site.test.js) and update the [launch checks](landing-page.md#launch-checks). Run `node tools/site.js` and the same checks, commit and push main.
4. On [npm][npm] → Settings, add GitHub Actions as trusted publisher. Use the exact owner and repository from [GitHub][github], workflow filename `release.yml` and environment `npm`. Under allowed actions select **Allow npm publish**. Staging alone cannot run the release workflow. Leave dist-tag management off. Complete the first successful trusted publish within **two days** or recreate the trust.
5. Set the GitHub Actions repository variable `NPM_RELEASES` to `on`. On the tested main commit create the matching tag, for example `git tag v0.1.0`, then `git push --no-follow-tags origin refs/tags/v0.1.0`. Under Actions → Release, wait for tests and review the exact tag and commit before approving the deployment.

**See** Check the stable version with `npm view agenttales@latest version` and follow npm’s provenance link to that commit. Disallow token publishing in npm settings. Verify the packaged instructions and make the published commands the default in both guides. Check and push any changes. Create a GitHub release from the published tag with the dated notes.

**Cost** $0 for [public packages](https://docs.npmjs.com/about-public-packages/) and standard public CI.

**Undo** Remove `NPM_RELEASES`, cancel pending runs and remove the trust. Deprecate a bad version and publish a fix. Under [npm’s unpublish policy](https://docs.npmjs.com/policies/unpublish/), removal requires no dependent packages. After 72 hours it also requires one maintainer and fewer than 300 downloads in the last week. A removed version can never be reused. Removing every version blocks new publication for 24 hours. Removing a GitHub release leaves npm unchanged.

## 5 · Site

**Where** [Repository][github] → Settings → Pages → Build and deployment. See [Pages with Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

**Do** Signed out, check the tour’s GitHub links and compare the page with the [approved brief](landing-page.md). With an empty home, project folder, board directory and fresh cache each time, run `npx github:cdimartino/agenttales` and `npx github:cdimartino/agenttales demo`. Expect no projects in the first case and the three samples in the second. Stop each with Ctrl+C and confirm cleanup. Only when both work, select GitHub Actions as the source. Set the Actions repository variable `SITE_PAGES` to `on`. Under Actions → Site choose Run workflow on `main`. Later pushes to main repeat it.

**See** Open the [preview][preview]. Check the tab says AgentTales and follow Features → Demo → Ridgeline → AgentTales. Share previews use the final address and wait for step 6.

**Cost** $0 on GitHub Free for this public repository with standard runners.

**Undo** Remove `SITE_PAGES` and cancel queued runs. If a domain points here, follow [Going back](domains.md#going-back) **before** unpublishing so another site cannot claim the name. Then use Settings → Pages → Unpublish site.

## 6 · Domains

**Where** and **Do** Follow [steps 6–10](domains.md#6--claim-the-name-before-publishing-addresses) for .dev. Keep the stack at `site`. Expect **later** for .org web redirects and .cc delegation. The .org zone and mail checks must still pass. **See** Confirm [the site][home] opens with GitHub’s certificate and HTTPS enforced. **Cost** [Monthly budget and renewals](domains.md#monthly-cost). **Undo** [Going back](domains.md#going-back).

## 7 · Check

**Where** Use a signed-out browser, a fresh folder and the [list below](#links-that-cant-work-yet).

**Do** Use the gear beside About to add [the copy below](#for-githubs-about-box). Until npm publication, exclude the deferred registry destination and check the other destinations individually. After publication run `node tools/links.js --online` from the checkout. Exit 0 means all answered, 1 means a missing address and 2 means an inconclusive check with no known missing address. Open failures and refusals by hand. The private form needs a signed-in account. The preview may now redirect to the custom domain.

Paste [home][home] and [Features][features] into an unsent draft to inspect the previews. Open [Issues][issues] → New issue. Expect a sign-in prompt when signed out. Signed in, open all three forms without sending.

In a new empty folder on the Mac use a fresh shell without credentials. Run `export HOME="$PWD" npm_config_cache="$PWD/cache" AGENTTALES_HOME="$PWD/home" KANGENTIC_DATA_DIR="$PWD/boards"`, then `npx github:cdimartino/agenttales --port 0 --read-only`. Check the printed address shows no projects, then press Ctrl+C. Run `npx github:cdimartino/agenttales demo` and stop it with Ctrl+C.

**See** Follow links between GitHub, the guides and the site. Check both previews, the privacy warning, three made-up projects and clean shutdown.

**Cost** $0 beyond the running site.

**Undo** Discard the draft, close the forms and clear a stranded demo with `npx github:cdimartino/agenttales demo --remove`. Reverse earlier steps in order from 6 back if necessary.

## For GitHub’s About box

See what your coding agents finished, what they're doing and what they need from you.

Website — [AgentTales][site]. Add it when step 6 succeeds.

Topics

coding-agents, ai-agents, claude-code, codex, developer-tools, progress-report, dashboard, kangentic, backlog-md, beads, task-master, local-first, nodejs

## Links that can’t work yet

Local Markdown links work before launch. The www link in [the domain check](domains.md#10--check-the-result) now works. Provider dashboards require their own sign-ins.

| Destination | Ready after step |
|---|---|
| [Repository][github], [issues][issues], [releases page][releases] | 2, with release notes in 4 |
| [Guide directory][guides], [removal][removal], [agents][agents], [import][import], [login][login], [boards][boards], [looks][looks] | 2 |
| [Security][security], [privacy][privacy], [licence][licence], [scope][scope] | 2 |
| [Discussions][discussions] and [private vulnerability reports][report] | 3 |
| [npm package][npm] | Deferred until the registry release in step 4 |
| [Pages preview][preview] | 5 |
| [Website][site], [home][home], [Features][features], [share picture][share] | 6 |
| [Browser demo][demo], [Ridgeline][ridgeline], [Stockwell][stockwell], [Switchover][switchover] | 6 |

`npx agenttales`, `npx agenttales demo` and `npm install -g agenttales` need step 4’s stable version.

[agents]: https://github.com/cdimartino/agenttales/blob/main/docs/agents.md
[boards]: https://github.com/cdimartino/agenttales/blob/main/docs/boards.md
[demo]: https://agenttales.dev/demo/
[discussions]: https://github.com/cdimartino/agenttales/discussions
[features]: https://agenttales.dev/features.html
[github]: https://github.com/cdimartino/agenttales
[guides]: https://github.com/cdimartino/agenttales/tree/main/docs/guide
[home]: https://agenttales.dev/
[import]: https://github.com/cdimartino/agenttales/blob/main/docs/import.md
[issues]: https://github.com/cdimartino/agenttales/issues
[licence]: https://github.com/cdimartino/agenttales/blob/main/LICENSE
[login]: https://github.com/cdimartino/agenttales/blob/main/docs/start-at-login.md
[looks]: https://github.com/cdimartino/agenttales/blob/main/docs/looks.md
[npm]: https://www.npmjs.com/package/agenttales
[preview]: https://cdimartino.github.io/agenttales/
[privacy]: https://github.com/cdimartino/agenttales/blob/main/docs/privacy.md
[releases]: https://github.com/cdimartino/agenttales/releases
[removal]: https://github.com/cdimartino/agenttales/blob/main/docs/guide/getting-started.md#remove-your-settings
[report]: https://github.com/cdimartino/agenttales/security/advisories/new
[ridgeline]: https://agenttales.dev/demo/ridgeline.html
[scope]: https://github.com/cdimartino/agenttales/blob/main/docs/plan.md#what-it-wont-become
[security]: https://github.com/cdimartino/agenttales/blob/main/SECURITY.md
[share]: https://agenttales.dev/pictures/share.png
[site]: https://agenttales.dev
[stockwell]: https://agenttales.dev/demo/stockwell.html
[switchover]: https://agenttales.dev/demo/switchover.html
