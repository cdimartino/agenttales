---
id: L1
title: Go public
release: 0.3
size: S
needs: G2, C6
owns: docs/launch.md, docs/domains.md, infra/, links.json, package.json, CHANGELOG.md, README.md, SECURITY.md, docs/landing-page.md, docs/open.md, docs/plan.md, docs/guide/, site/, test/, .claude-plugin/plugin.json, .github/workflows/, src/chrome.js, src/first-run.js, tools/links.js, web/shipped/, tools/check-domains.js
state: done
---
# L1 · Go public

Everything here needs the owner. Prepare all of it, then ask.

## Build

- Change `web/shipped/` only if the isolated gallery misses the 34 ms target while the plain scrolling page passes.

- Read [the G2 findings and choices](../docs/gates/0.3.md#what-l1-asks-the-owner). Settle the public identity, export contents and approved tour wording before publishing.
- Check docs/launch.md once more and docs/domains.md against how GitHub, npm, AWS and Spaceship work today.
- Before asking, compare the approved S6 front page with [the brief](../docs/landing-page.md). Every item under *Not true yet* must work or leave the page with the owner's agreement. Check GitHub and both GitHub npx commands before opening the site.
- Ask with `Needs owner:` for the choices only he can make: whose GitHub account, whether to publish the history or a fresh start, and that the domains may be set up in his Route 53 at the monthly cost written in docs/domains.md. Recommend an answer to each.
- After his answer, do only the steps he agreed to. He signs in, pays, accepts terms and changes the name servers at Spaceship himself. Follow the order in docs/domains.md, and run `tools/check-domains.js` after each step. Then check the public site, repository and package as a stranger.

- Once the repository is public, turn on private vulnerability reporting with the owner's approval. Check the form linked in SECURITY.md as a stranger.

### .dev live, .org and .cc later

Launch .dev. Both .org web redirects are paused for L3 and do not block L1. Check .org delegation, mail and the absence of wildcards. After both registry and parent DNS checks clear, wait the previous DS lifetime for each name separately. That is 30 minutes for .dev and 1 hour for .org. Repeat both checks before asking for a switch. Keep .cc on Spaceship for L2, with its own 24-hour wait. Its Route 53 zone may exist but its certificate, addresses and redirects must wait. A surprising delegation is still a fault.

### GitHub distribution first, 31 December 2026

Launch from the reviewed GitHub repository. Verify both GitHub npx commands before Pages. Defer the registry package, its links, the stable release tag and the trusted publisher until the owner can publish separately.

## Done when

- The owner's words agreeing to each public step are quoted in the notes
- agenttales.dev, the GitHub repository and `npx github:cdimartino/agenttales` all work from a clean folder, and link to each other
- www.agenttales.dev leads to agenttales.dev over HTTPS, keeping the path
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
- On 31 December both checks cleared all three names at 03:04:43 UTC. Wait until 1 January at 03:05 UTC or later and repeat both before any delegation. The ownership code fits the template. The current name servers returned no common web, verification or mail records.
- The first two private test runs failed. Browser startup and motion checks now work on the hosted machines. Wider lettering reproduced both Linux layout failures locally. The result section needed 741 pixels instead of 640 and the demo notice needed 70 instead of at most 64. Adjusted column widths and spacing. Checked both themes at 992 and 375 pixels, including the 44-pixel controls.
- Fixed a contrast check that sampled neighbouring ink beyond a shortened label. It still rejects low contrast inside the label. Compared the actual title paint with and without clipping. Waited for the simulated Windows receipt check to release the folder and avoided a broken pipe while listing the export. These changes passed locally, with 743 tests passing and 24 skipped. They still need hosted tests.
- On this Mac all three 300-card runs opened in 101–146 ms with a 95th percentile frame interval of 16.7–16.8 ms. Both hosted Macs measured 66.7 ms while scrolling despite a 16.6 ms idle interval. Kept the 34 ms limit and added a plain scrolling comparison. Windows also ran out of network buffers and reached the 15-minute job limit. Nobody tried these layouts or scrolling on a hosted machine by hand.

### First two domains and private checks

- The first zones attempt reached record creation. Reading back the servers and rolling back both need a query logging permission. Nothing was delegated. L1 now keeps .cc at Spaceship, omits it from certificate validation and redirects, and flags any change to its expected delegation. The public check returned 2 for .dev and .org waiting, with .cc marked later.
- Both isolated hosted Mac checks measured 66.6–66.7 ms even on plain scrolling. Only the frame comparison is unmeasurable when that same run misses 34 ms on a plain page. The one-second opening limit still applies. Both isolated Windows checks passed, as did the Linux page checks for project looks.
- With extra letter spacing the Linux result section still reached 714 pixels and the mobile notice 70. Adjusted spacing again. Local checks measured 640 and 53 respectively in light and dark at 992 and 375 pixels. No person tried these layouts.
- The Linux title comparison found every reference pixel plus one extra on the edge. Compare ink against its own background, reject every missing pixel and still check the neighbouring cards and focus outline. Both local copies passed 752 tests, 24 skipped. All nine private jobs passed, including the four Windows parts in 5m23s to 7m13s. Both hosted Macs reported the frame comparison as unmeasurable. On the local Mac three gallery opens took 109–127 ms and scrolling measured 16.7 ms at the 95th percentile.
- On retry the zones stage succeeded. The checker found the mail records, no wildcard and the ownership record. All four new .dev servers returned the expected TXT. Both registry reports and all eleven parent servers confirmed no DS. A local NS query gave an empty answer, so the guide now gets the full lists directly from a root server. No person has tested the live redirects or install.

- Both .dev and .org delegations now match the stack on all eleven parent servers and in the latest registry checks. The stack check reports .cc as later. It returns 2 while the site and redirects are unpublished. Both revised AWS policies passed Access Analyzer with zero findings. The owner confirmed GitHub verification and attached the policies.

### Public repository and first package

- Opened the fresh history after all nine private jobs passed. Confirmed the tag and npm review controls. A signed-out download of the candidate matched all 416 release files. The tour's 13 GitHub links returned 200. The private reporting form led to sign-in. Nobody outside the project has tried the form.
- Eight jobs passed in the first public run. The Windows Node 24 discovery test took 2.15 seconds with a 1.2-second deadline. It now checks all nine responsive projects before expiring the stuck read. Both local copies passed 753 tests with 24 skips. The targeted Windows test passed in 1.19 seconds. The application did not change.

- The next public run exposed a separate Windows Node 22 cleanup failure. The missing-reply test now waits for the stand-in to close before removing its folder. Its targeted run passed. Two offline npm commands timed out locally, then both copies passed the full checks again.
- All nine [public jobs](https://github.com/cdimartino/agenttales/actions/runs/52990677132) passed on `e1bd167`. One Windows job needed a fresh runner after Chrome timed out at startup. Kept the same limits. The rerun passed 368 tests, including both fixes. The signed-out archive matched again. The preview package dry run held 107 files in 1,693,528 bytes.

### Slow starts

- A simulated 2.5-second cold start reproduced all three Mac failures. Two Backlog.md tests now allow five seconds for each fake command and distinguish a version timeout from an answer timeout. The PNG test allows ten seconds for worker startup, five rejections and the successful next image together. The three cases passed with the same delay on Node 22 and 24. The full local suite passed 753 tests with 24 skips. The application and 34 ms scrolling target are unchanged.

### Running from GitHub

- Ran the normal, read-only and demo commands from the public GitHub repository with new folders, homes and caches, no registry access and no browser launch. The first two returned empty boards and the demo returned all three samples. Verified clean shutdown. First-run help still suggested the unavailable registry command on the original public version.
- Switched both copy buttons and the setup and removal examples to the GitHub command. Removed the registry links from the README and Features. The inventory has 56 working entries and one coming. Checked light and dark at 992 × 640 and 375 × 812. All ten desktop sections fit at 640 pixels with every question opened individually. The tests also checked that both commands fit at 320 pixels.

- Updated first-run help and the link checker. Reproduced the stale command in the package and the README before the fix. Both the worktree and the reviewed export passed 757 tests with 24 skips. All nine [hosted jobs](https://github.com/cdimartino/agenttales/actions/runs/53041892212) passed on `fe2e066`. All 416 files matched the signed-out download. All 13 GitHub links opened. Repeated the three clean starts and checked first-run help at both widths in both themes.
- The first Site run on that commit skipped. The [manual deployment](https://github.com/cdimartino/agenttales/actions/runs/53042963329) served the tour, Features, Demo, Ridgeline and the link home. GitHub verified the custom domain. The home page still returned a cached 404 while Features worked. After [redeploying the same commit](https://github.com/cdimartino/agenttales/actions/runs/53043162690), the domain check confirmed the claim.
- The first update stopped before a change set because the AWS CLI needs an extra read on an existing stack. Added the check to step 5 before assigning the name. The domain checker returned 2 with both delegations right and the web records still waiting.

- The stack update succeeded after the permissions check. GitHub recognized both names as valid and eligible for HTTPS. Public IPv4 and IPv6 answers matched and no certificate authority restriction blocked Let’s Encrypt. After an hour the default certificate was still served for both names. Kept the claim in place.

### Live site

- GitHub issued a trusted certificate for both .dev names. Enabled HTTPS enforcement and verified the home page, browser demo and the permanent www redirect with a path and query. Set the repository website and restored both README links. The launch test now requires both.
- CloudFront rejected both the stack-issued certificate and a separately issued certificate. Both updates rolled back. Before the pause the domain check returned 2 with both .dev names working and both .org names waiting.

- On 1 January, the old checker returned 2 because the paused redirects had no addresses. Both the bare command and the stack’s unchanged Check now exit 0. The .dev certificate had 89 days left. The www redirect kept the exact path and query in one HTTPS 301. The four .org servers agreed on delegation, mail and no wildcard. Both .org web names show later for L3 and .cc shows later for L2.
- The new regression cases failed first, including an unexpected www alias that can look like missing addresses. They exercise the paused names with and without the stack’s server lists. A bad delegation, mail policy, wildcard or partial address set still fails. A failed lookup stays inconclusive. No live DNS records or accounts changed.

### Not done

The owner paused the redirects for agenttales.org and www.agenttales.org. L3 is parked in the backlog. The separate certificate was issued and remains unused. No alternate redirect service was set up. The owner deferred npm publication. No release tag, publisher trust or registry links on the tour. L2 takes the .cc delegation, certificate and redirects. No person has walked through the live site and installation.

### Independent verification, 1 January 2027

- Cloned `a202a8e` into an empty scratch folder. `tools/check.sh` passed with 762 passes, 24 skips and no failures. That included eight simultaneous saves, interrupted answers, hostile titles and three runs to the end of 300 finished cards. Opening took 91–126 ms and the 95th percentile frame interval was 16.7–16.8 ms.
- Checked the quoted approvals below against the public steps and the later decisions. A signed-out clone of public `e515654` had one fresh root and no tags. The public card omitted the approvals. The README, package metadata, executable, app, web and sample files matched the candidate. GitHub linked to the site and the README linked to the site and demo. The private report form led to sign-in.
- All 155 staged files matched HTTPS responses byte for byte. The tour's 13 distinct GitHub links returned 200. Opened all four attached pictures and checked the delivery note against the live copy. No film was attached.
- Ran `npx github:cdimartino/agenttales`, its demo and read-only mode with separate empty folders, homes and caches, registry access disabled, automatic opening off and system-assigned ports. All three returned HTTP 200 and matching package metadata. The project counts were 0, 3 and 0. All stopped on interrupt and closed their ports.
- `node tools/check-domains.js` exited 0. Three www requests returned 301 directly to the HTTPS apex, preserving paths, encoded characters, repeated keys and empty values. The explicit server-list check passed using public registry lists. I did not read the private stack outputs. In memory, removing one .org mail record, adding a wildcard or www alias, changing one .cc server or dropping the .dev redirect path each gave 1. Missing .org registry evidence and malformed command arguments gave 2.
- No deployment, signed-in settings check, visit count confirmation or trial with a person. Both .org redirects, .cc and npm remain deferred as listed above.

### Verification after adding the C6 dependency, 1 January 2027

- A clean clone of `cdca11d` passed `tools/check.sh` with 762 passes, 24 skips and zero failures. The plan check accepted all 30 cards. Eight simultaneous saves, interrupted replies and hostile text passed. All three 300-card runs reached the end in the scrolling test, with 93–186 ms to open and 16.7–16.8 ms at the 95th percentile between frames.
- Rechecked the quotes and deferrals against the launch steps. The anonymous GitHub clone at `e515654` had one root, no tags and no approval section. Its README, package, executable, app, examples and site matched the clean clone. GitHub and the README linked back to the site. The private reporting link requested sign-in. All 155 staged files matched the live site and all 13 GitHub destinations on the tour returned 200. The delivery note and four attached pictures matched. No film was attached.
- Repeated the GitHub npx starts in separate empty folders with fresh caches and homes, automatic opening off and the registry unavailable. Normal, demo and read-only returned 200 with 0, 3 and 0 projects. Each port closed on interrupt.
- The live domain check passed. Three HTTPS www requests kept paths, escapes, repeated keys and empty values in one 301. The checker passed with public registry server lists. In memory it rejected missing .org MX, a wildcard, a stray www alias, a changed .cc server and a lost .dev path. Missing registry evidence and malformed server lists returned 2. No private stack read, account changes, analytics confirmation or human trial. The deferrals above still apply.

### Reverification for Merge, 1 January 2027

- Confirmed `c341633` includes local main `20b2c88` and the C6 dependency. The unchanged `tools/check.sh` in a clean clone ran one suite of 786 tests, with 762 passes, 24 skips and no failures. It covered simultaneous saves, interrupted answers, hostile input and 300 finished cards.
- Rechecked the approvals, deferrals, delivery note and all four pictures. Public `e515654`, all 155 live files and 13 GitHub links passed the comparisons above. Fresh GitHub starts again returned 0, 3 and 0 projects and closed their ports. All three www redirects preserved the path and query. The live domain check passed and the simulated DNS and redirect faults still failed as expected. No private settings, analytics dashboard or human trial checked.
