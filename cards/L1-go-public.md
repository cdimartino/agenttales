---
id: L1
title: Go public
release: 0.3
size: S
needs: G2
owns: docs/launch.md, docs/domains.md, infra/, links.json, package.json, CHANGELOG.md, README.md, SECURITY.md, docs/landing-page.md, docs/open.md, docs/plan.md, docs/guide/, site/, test/, .claude-plugin/plugin.json
state: open
---
# L1 · Go public

Everything here needs the owner. Prepare all of it, then ask.

## Build

- Read [the G2 findings and choices](../docs/gates/0.3.md#what-l1-asks-the-owner). Settle the public identity, export contents and approved tour wording before publishing.
- Check docs/launch.md once more and docs/domains.md against how GitHub, npm, AWS and Spaceship work today.
- Before asking, compare the approved S6 front page with [the brief](../docs/landing-page.md). Every item under *Not true yet* must work or leave the page with the owner's agreement. Check GitHub and both plain npx commands before opening the site.
- Ask with `Needs owner:` for the choices only he can make: whose GitHub account, whether to publish the history or a fresh start, and that the domains may be set up in his Route 53 at the monthly cost written in docs/domains.md. Recommend an answer to each.
- After his answer, do only the steps he agreed to. He signs in, pays, accepts terms and changes the name servers at Spaceship himself. Follow the order in docs/domains.md, and run `tools/check-domains.js` after each step. Then check the public site, repository and package as a stranger.

- Once the repository is public, turn on private vulnerability reporting with the owner's approval. Check the form linked in SECURITY.md as a stranger.

## Done when

- The owner's words agreeing to each public step are quoted in the notes
- agenttales.dev, the GitHub repository and `npx agenttales` all work from a clean folder, and link to each other
- agenttales.org, agenttales.cc and each `www.` lead to agenttales.dev over HTTPS, keeping the path
- Steps he didn't agree to are listed as not done

## Notes

### Launch rehearsal, 30 December 2026

The initial rehearsal covered the approved design before publication was authorized.

- Checked GitHub, npm, AWS and Spaceship against the provider pages in [Launch](../docs/launch.md) and [Domains](../docs/domains.md). Start the long DNS wait first. Check private builds within the included allowance. Open the tour only after both plain npx commands and the GitHub destinations work.
- Rehearsed a one-commit export of 414 files with a stand-in author and committer. The board configuration was absent. The path and email checks passed. An independent reader found no apparent credentials or private projects. Approval quotes stay in the private copy. Tested their removal with a made-up reply.
- Corrected the package description. Read-only mode is optional. Prepared the six groups of wording changes, including explicit file discovery and a link to full removal instructions. At 992 × 640 three original sections took more than a screen. With closer spacing all ten fit in both themes, including all seven answers opened individually. Also checked at 375 pixels. No change to the headline, pictures, order or wheel controls.
- Rehearsed 0.1.0-rc.0 and 0.1.0 on Node 24 using local tarballs and offline publication dry runs. Each held 107 files. The stable guide tests exercise both npx and installed examples. The staged Features page counts 56 working entries and one coming. Set the real dates at release.
- The public npm and GitHub lookups returned 404 with 200 controls. The signed-in repository lookup also found no match. These checks reserve nothing. The domain checker exited 2, waiting on all three names with DNSSEC enabled. The .cc registry still gave 86,400 seconds. Wait at least that long after confirmed removal before changing name servers.
- Two simultaneous full runs hit timeouts on this Mac. Run them separately. The revised tour then passed 736 tests and the stable rehearsal passed 739, each with 24 skips and no failures. The guide tests now disable npm update notices and use a loopback registry as well as offline mode.
- No person tried the guides, a public install or the security form. Hosted builds, live links, billing, certificate issuance and redirects remain unverified.

### Launch progress

- Applied the approved tour wording and spacing. The npm commands and GitHub destinations still depend on launch. Keep Pages off until both work.
- On 31 December at 02:38 UTC the domain check still returned 2. All three names had DNSSEC enabled. No delegation wait has started. Check the registry again after the owner turns signing off at Spaceship.
- Confirmed the proposed account, GitHub noreply identity and SSH access. After the owner checked the included credit and hard spending limit, pushed the clean single-commit export to the private repository. GitHub returned the expected tree and no parents or tags. Site skipped as intended.
- The owner needed directions to disable DNSSEC. After the change, registry reports and direct DNS answers disagreed in both directions. Added the Spaceship controls and a test requiring both checks before starting the 24-hour wait.

### Not done

The private test results, public settings and private reporting form, npm releases, Pages, DNS deployment, name server changes, live redirects and signed-out checks are pending. No requested step was declined.
