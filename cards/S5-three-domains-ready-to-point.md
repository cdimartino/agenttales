---
id: S5
title: Three domains, ready to point
release: 0.3
size: M
needs: F1
owns: infra/, docs/domains.md, tools/check-domains.js, test/domains.test.js
state: done
---
# S5 · Three domains, ready to point

The owner registered agenttales.dev, agenttales.org and agenttales.cc at Spaceship on 29 December 2026. Their DNS will be in his AWS Route 53. This card prepares all of it, so that on the day it takes minutes. It changes nothing at AWS or Spaceship: L1 does that, with his leave.

## Build

- agenttales.dev is the site, on GitHub Pages. agenttales.org, agenttales.cc and every `www.` go to it for good, keeping the path. Browsers only open .dev names over HTTPS, so there is no plain HTTP to fall back on.
- `infra/domains.yml`, a CloudFormation template: a hosted zone for each name, GitHub Pages' records and its ownership check for .dev, a certificate and a redirect for the others, and records that say none of the three sends mail. No wildcard records. The owner's existing site template and its docs show how the owner does this already: read them, and don't change them.
- GitHub Pages takes one name for a site, as far as we know. Check that, and look up today's way to redirect whole domains over HTTPS from Route 53. Compare what each way costs a month and choose the simplest cheap one.
- Order matters. A certificate checked by DNS waits until Spaceship points at the zones' own name servers, which are not the four it was registered with, and a Pages name nobody has claimed can be taken by a stranger. Write the steps so that neither can go wrong.
- `docs/domains.md`: each step on Spaceship, AWS and GitHub, with links, what to expect, how long it takes, the cost a month, and how to go back. Commands the owner can paste, naming no account number or key.
- `tools/check-domains.js`: looks from outside and says in plain words what is right, waiting or wrong for each name: name servers, records, certificate, redirect, page.

## Done when

- The template passes a checker that needs no AWS account. Any tool for that stays in scratch
- The check tool is right about made-up answers for each state, and says the truth about today: no name leads anywhere yet, and each points at name servers that don't hold it
- Each step in docs/domains.md follows from the one before, and a fresh agent finds no gap when reading it as the owner. Say it was an agent
- The monthly cost is written down with a link to the price and the date it was read
- Nothing was changed at AWS, Spaceship or GitHub

## Notes

29 December 2026. Prepared one CloudFormation stack in three stages. The zones and mail denials come first, GitHub Pages addresses only after verification and claim, then a CloudFront function and a four-name certificate. Pages handles www on .dev. [The guide](../docs/domains.md) compares the options and gives the launch and rollback commands. Budget $1.50 per month for three Standard zones plus DNS queries at light traffic, assuming the shared CloudFront allowances cover the redirects.

**Unexpected live result.** The domains already pointed at Amazon servers, but none served these zones. This is a dangling delegation. The owner should restore Spaceship's own servers now as in step 0. The public check exited 1. Its three name server lines were identical.

```text
agenttales.dev    wrong   4 of 4 refuse this zone. Unsafe delegation! See step 0.
agenttales.org    wrong   4 of 4 refuse this zone. Unsafe delegation! See step 0.
agenttales.cc     wrong   4 of 4 refuse this zone. Unsafe delegation! See step 0.
```

The other 27 lines were waiting, including the unclaimed Pages site. A blocked network gave “couldn't look” and exit 2. The checker samples IPv4 for web requests and verifies both families in DNS. Parallel questions sharing one resolver timed out here. Separate resolvers returned the four matching name servers, four A and eight AAAA answers on a working Route 53 zone. A working Pages www address returned a trusted certificate and one 301 preserving `/a%20check/x?y=%2F&z=1`.

**Checks.** Scratch-only cfn-lint 1.64.0 with informational checks in us-east-1 exited 0 offline. Broken zone and protocol copies each exited 2. Twenty-six domain tests cover made-up answers, the actual function in Node, template safeguards, commands, output and rollback. Six separate changes to scratch copies caught a wildcard, account number, key prefix, lost retention, double encoding and a wrong Pages address. Checked the live report in light and dark at 390 and 1024 pixels.

**Walkthrough.** Fresh agents read the guide and template as the owner. The first caught DNSSEC timing, an ambiguous claim check, unsafe rollback from an earlier stage and when to save the verification record. The second caught a gap when resuming after withdrawing addresses. After fixes a third agent found no blocking gap. No person tried the clicks. Can the owner follow the guide unaided? L1 is the first real trial. No stack has been deployed or certificate issued by this work.

**Read only.** No sign-ins, deployments, pushes or changes at AWS, Spaceship or GitHub. Public lookups used the three AgentTales domains, their awsdns servers, pubapi.registry.google, rdap.publicinterestregistry.org, tld-rdap.verisign.com, Pages at 185.199.108.153, and public controls on amazonaws.com, aws.amazon.com, awsstatic.com, aws.com, npmjs.com, opensource.guide, brew.sh, semver.org, choosealicense.com and jqlang.org. Provider references and prices are linked in the guide. For S4 keep AgentTales in the page title and set the custom domain in repository settings for Actions.

**After review.** Added separate tests for four matching Amazon servers belonging to the wrong zone and for one server disagreeing with the registry. A check of the status alone can hide a missing comparison. Disabling each comparison separately failed its own test. Nine deliberate faults in scratch each failed the intended test, including changes to stage conditions, mail rules, HTTPS trust and the missing [L1 walkthrough question](../docs/open.md). All 52 repository tests passed on the corrected files. A new public check still found all four servers refusing each name. No person has tried the launch.

**Verification, 29 December 2026.** Run from a clean clone of d85a1e4 by an agent that neither built nor reviewed it. Verified.

- `tools/check.sh` passed, 52 tests. A fresh cfn-lint 1.64.0 with informational checks, us-east-1, exited 0. A broken zone reference and a broken protocol each exited 2. Working out the template by hand for each stage gave addresses only from `site`, and the certificate and redirects only in `redirects`.
- The live check exited 1: all three names refused by 4 of 4, the other 27 lines waiting. `dig` to each of the four servers for each name was refused too, all 12 times.
- Made-up answers for the whole launch, step by step, gave the lines the guide promises, ending in exit 0. Addresses before the claim, a deleted zone and a skipped step 0 were all wrong. Eight new faults in scratch copies each failed a test.
- Tried to break it: endless, dripping, silent and garbage replies, bad DNS, no network, bad options, two runs at once, one stopped half way, 20,000 names. It never hung past 8 seconds a look, called nothing right that wasn't, and printed no control characters. The pasted commands parse in bash against a stand-in `aws`, and stop with “repeat step 2” if the owner or code is lost.
- Prices, free amounts, Pages addresses, 72 hours and `rawQueryString()` were read again at AWS and GitHub and agree. AWS's own pages don't say that `Rules` may use `AWS::Region`, but a published template does the same. If AWS refused it, step 3 would stop before anything is made or billed.
- Another fresh agent read the guide as the owner and found nothing blocking. Rough edges for L1: CloudShell may close during step 9 while AWS carries on. The github.io address probably leads nowhere between steps 6 and 8. Step 1 doesn't say that the stage command is under *Going back*, nor that step 3's second command prints **Check** again. Step 3 gives no command for deleting a failed stack. When going back, open github.io in a private window.
- Not tried: a deployment, any signed-in page, a person following the guide. Nothing was changed at AWS, Spaceship or GitHub.
