# Point the AgentTales domains

**Live on 1 January 2027.** The stack stays at `site`. [AgentTales](https://agenttales.dev/) is live on GitHub Pages and www.agenttales.dev redirects to it over HTTPS. Route 53 serves .dev and .org. The two .org redirects are paused for L3. Leave the issued certificate and its validation records in place. The .cc zone is reserved and billed, with the name still at Spaceship for L2.

For a routine check, run the command in step 0 or the stack’s **Check** output and read [step 10](#10--check-the-result). Steps 1–8 document setup for an approved launch or recovery. Do not repeat them on a healthy site. Run the check after each change.

## 0 · Make the names safe now

From the repository folder on the Mac with Node 22.15 or newer, run the public check.

```sh
node tools/check-domains.js
```

Check all three names in Spaceship. If they use Spaceship's own servers and the check says **waiting** for name servers, leave them there until step 4. [Spaceship enables DNSSEC by default](https://www.spaceship.com/blog/dd-domain-name-portfolio-management/). Either setting is fine while parked there.

**If Amazon servers refuse the domain**, this can be a [dangling delegation](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/protection-from-dangling-dns.html). Someone else could gain control. If DNSSEC is on, ask Spaceship support to clear the old DS records and leave the current servers in place until the wait below has elapsed.

For an emergency return before a stack exists, use the corresponding line below on the Mac. In the answer section, a DS record means it is still signed. Only start the wait in step 4 for that domain when the authoritative reply shows `status: NOERROR`, `aa` in the flags and `ANSWER: 0`. For a timeout, missing authority or a longer lifetime, check with support first. Repeat before switching.

```sh
dig @ns-tld1.charlestonroadregistry.com agenttales.dev DS +norecurse
dig @v0n0.pir-ns.org agenttales.org DS +norecurse
dig @ac1.nstld.com agenttales.cc DS +norecurse
```

Only for domains with refusing servers, open [Spaceship Advanced DNS](https://www.spaceship.com/knowledgebase/connect-domain-custom-nameservers/) from the link in that guide. Choose **the affected domain → Nameservers → Change**, select Spaceship's own default servers and confirm. Check **agenttales.dev**, **agenttales.org** and **agenttales.cc** separately. The exact default label is behind sign-in. This takes a few minutes and needs no AWS account. Never restore the original four.

Check that Spaceship shows its own servers and run the command again. Expect **waiting** for .dev and .org and **later** for .cc. That means no Amazon delegation, so confirm the actual provider in Spaceship. If already safely delegated to your own zones, keep them and compare against the stack as in step 3.

**Reading the check.** Follow the named lines at each step. Later lines can wait. A wrong line needs attention. If the tool couldn't look, retry with unrestricted DNS and web access before trusting that line. Exit codes are 0 when every line is **right** or **later**, 1 for anything wrong and 2 otherwise. Only the .org web redirects and .cc delegation can be **later**. The tool reads all three registries and asks the .dev and .org Amazon servers directly. For .cc it accepts only the two current Spaceship servers, launch1.spaceship.net and launch2.spaceship.net. Investigate any change, including a partial Amazon delegation. Cached answers can lag by [up to 48 hours](https://www.spaceship.com/knowledgebase/connect-domain-custom-nameservers/).

## 1 · Prepare the accounts

Start before the site opens. Use the approved GitHub login throughout. You need access to the owner’s Pages settings for verification and repository admin access later. Check for existing services as in step 4 before spending money. If the names are unused, the owner can start step 4’s DNSSEC wait now. Leave the name servers alone.

Sign in to the intended AWS account with a non-root identity. Use temporary access for the launch. The broad managed policies covering the work are [AmazonRoute53FullAccess](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AmazonRoute53FullAccess.html), [CloudFrontFullAccess](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/CloudFrontFullAccess.html), [AWSCertificateManagerFullAccess](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSCertificateManagerFullAccess.html), [AWSCloudFormationFullAccess](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSCloudFormationFullAccess.html) and [AWSCloudShellFullAccess](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSCloudShellFullAccess.html). Use only the approved scoped permissions. Include `route53:ListQueryLoggingConfigs` for CloudFormation reads of hosted zones. Without it the stack can create records but fail to return the name servers or roll back.

Choose one Bash session for the AWS commands. CloudFront [needs its certificate in us-east-1](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html).

- In [CloudShell in N. Virginia](https://us-east-1.console.aws.amazon.com/cloudshell/home?region=us-east-1) use **Actions → Upload file** to put [domains.yml](../infra/domains.yml) in the home folder. Run `cd ~`.
- On the Mac with AWS CLI and temporary access, start in the checkout and run `cd infra`. Set `export AWS_PROFILE=YOUR_LAUNCH_PROFILE` using the named profile the owner signed into.

```sh
export AWS_REGION=us-east-1
aws sts get-caller-identity
```

Confirm the account and role with the owner before going on. Stop on any mismatch.

```sh
ls -l domains.yml
aws route53 list-hosted-zones-by-name --query "HostedZones[?Name=='agenttales.dev.' || Name=='agenttales.org.' || Name=='agenttales.cc.'].[Name,Id]" --output json
```

Allow five minutes. Expect the uploaded file and `[]`. Check [CloudFormation stacks](https://us-east-1.console.aws.amazon.com/cloudformation/home?region=us-east-1#/stacks) for an existing `agenttales-domains` too. If any zone or stack exists, stop and identify it before creating anything. Resume a known deployment from its last completed stage.

## 2 · Get the ownership code

Open [GitHub profile settings → Pages](https://github.com/settings/pages). For an organization use its settings → Pages. Choose **Add a domain**, enter `agenttales.dev` and add it. Allow a minute. Expect a TXT record named `_github-pages-challenge-OWNER.agenttales.dev`. Copy just its value without quotes. Leave **Verify** for step 5.

In the same session paste one line at a time and answer each prompt before pasting the next line. After reconnecting or for rollback, repeat the folder, profile and identity checks in step 1 and this block. The public code is also in the stack's Parameters after step 3.

```sh
read -rp 'GitHub owner login: ' owner
read -rp 'GitHub TXT value: ' code
```

## 3 · Create only the zones and proof

**Billing starts here.** See [monthly cost](#monthly-cost) before running this. Creating three zones on 31 December costs up to $1.50 extra once, with another month billed on 1 January. Confirm the extra cost before starting early.

```sh
aws cloudformation deploy --region us-east-1 --stack-name agenttales-domains --template-file domains.yml \
  --parameter-overrides Stage=zones GitHubOwner="${owner:?repeat step 2}" GitHubChallenge="${code:?repeat step 2}"
aws cloudformation describe-stacks --region us-east-1 --stack-name agenttales-domains \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output text
```

Expect success in a few minutes. Keep the outputs. **DevServers**, **OrgServers** and **CcServers** each list four servers. Copy the full **Check** value starting with `node` to the Mac terminal in the repository. Reuse that exact command for every subsequent check. It checks the new .org and .dev servers even before delegation. Save CcServers for L2. Do not use them at Spaceship yet.

Expect **mail** and **no wildcard** right for .dev and .org and **ownership** right for .dev. Name servers should still say waiting. Confirm the challenge TXT value matches step 2 in [Route 53 → Hosted zones](https://console.aws.amazon.com/route53/v2/hostedzones). The checker can see a challenge but cannot see GitHub's verification status. Leave the TXT in place.

If any deploy fails, read the first failure in the stack's **Events**. Wait for rollback. A failed update normally leaves the last working stage. If initial creation ends at `ROLLBACK_COMPLETE`, confirm nothing points there, delete the failed stack, check step 1 again for retained hosted zones and retry after fixing the cause. If rollback fails, stop and resolve the failed resource in Events first.

## 4 · Give each name its own four servers

Save a copy of the current records for each name, including mail and verification TXT records. These zones disable mail. Stop if any existing service or verification still needs a record. Arrange its migration before continuing.

In [Spaceship Advanced DNS](https://www.spaceship.com/application/advanced-dns-application/) select each domain and **turn off DNSSEC** if enabled. Choose **DNSSEC → Disable** and confirm. Keep the current name servers in place. If the control is unavailable, ask Spaceship support to remove the registry DS records before the move to unsigned zones.

Run **Check** until the .dev and .org name server lines say waiting without a DNSSEC warning. The registry report and DNS can disagree during the change. Also run the corresponding `dig` commands in step 0 for each name being moved. For each domain repeat the DS query against **every** parent server. Get the current names from the rightmost column of the root referrals below. An empty list is a failed check. A local resolver can return no servers even when the parent is answering.

```sh
dig @a.root-servers.net dev. NS +norecurse +noall +authority
dig @a.root-servers.net org. NS +norecurse +noall +authority
```

On 31 December the root listed five servers for .dev and six for .org. Each DS answer must show `status: NOERROR`, the `aa` flag and `ANSWER: 0`. If the checks disagree, leave the servers alone and retry later.

Record when both checks first pass for each domain separately. **Wait** for its previous DS lifetime to expire. On 30 December the lifetimes were **30 minutes** for .dev, **1 hour** for .org and **24 hours** for .cc. Use any longer lifetime the provider gives. Repeat both checks immediately before each switch. Leave .cc at Spaceship until L2. Its wait does not delay the other two.

In [Spaceship Advanced DNS](https://www.spaceship.com/knowledgebase/connect-domain-custom-nameservers/) select each domain → **Nameservers → Change → Custom nameservers**. Replace the list, one server per field. Use DevServers for .dev and OrgServers for .org only. Omit any final dots. Use **+ Add nameserver** as needed, then **Save nameserver settings**. Stop on any unexpected warning about lost connections. Confirm each change.

Allow minutes for registry updates and up to 48 hours for old answers to expire. Run **Check** until **name servers** is right on .dev and .org and step 3's records remain right. For a mismatch compare the four entries again. For a refusal return to step 0. Leave the zones in place throughout.

## 5 · Verify on GitHub

Return to [the owner's Pages settings](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages). Choose **Continue verifying** if needed, then **Verify**. Wait for **Verified**. GitHub allows up to 24 hours for TXT changes. Recheck the login and value if it fails. Verification protects the name and its immediate subdomains including www from use by other GitHub accounts.

Before assigning the domain, check that the launch identity can read the existing stack's parameter names. The AWS CLI uses [`cloudformation:GetTemplateSummary`](https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudformation.html) for both updates even when every parameter is supplied. Creating the zones does not test this permission.

```sh
aws cloudformation get-template-summary --stack-name agenttales-domains --region us-east-1 --query 'Parameters[].ParameterKey'
```

Expect `Stage`, `GitHubOwner` and `GitHubChallenge`. Stop on a refusal. Ask the owner to allow this read on the launch stack only.

## 6 · Claim the name before publishing addresses

First finish [launch step 5](launch.md#5--site). Open `https://OWNER.github.io/agenttales/` with the approved login in place of OWNER and check the tab title and demo. Stop unless both work.

In the **agenttales repository → Settings → Pages → Custom domain**, enter `agenttales.dev` and **Save**. [GitHub Pages settings](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) control a GitHub Actions deployment. A repository CNAME file has no effect there.

Allow a few minutes. A DNS warning is expected. Reload and confirm the saved name, **Verified** in step 5 and **claimed** right in Check. It asks a Pages address directly. If any of those three checks fails, stop here and inspect the Pages deployment. The .dev web records, certificates, www redirect and page should still be waiting. If DNS already points at an unclaimed name, withdraw the site records as described below immediately. With GitHub CLI already signed in, you can also check the repository from its folder on the Mac.

```sh
gh api 'repos/{owner}/{repo}/pages' --jq '{cname,protected_domain_state}'
```

Expect `agenttales.dev` and `verified`.

## 7 · Publish the Pages addresses

Compare [GitHub's current A and AAAA lists](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) with the template before proceeding. Stop if they differ.

```sh
aws cloudformation deploy --region us-east-1 --stack-name agenttales-domains --template-file domains.yml \
  --parameter-overrides Stage=site GitHubOwner="${owner:?repeat step 2}" GitHubChallenge="${code:?repeat step 2}"
```

After a few minutes expect **site records** right. There are four addresses of each kind plus a www CNAME to the owner's github.io host.

## 8 · Wait for HTTPS and enforce it

Browsers require HTTPS on .dev. There is no HTTP fallback during issuance. [GitHub estimates up to an hour](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages) for HTTPS. Check for both .dev **certificate** lines, **page** and the www **HTTPS redirect** to be right. In repository Pages settings select **Enforce HTTPS** when available ([up to 24 hours](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)).

If stuck after a day, confirm the DNS check in GitHub and repeat checks 4–7. To restart issuance safely, withdraw site records first as below, keep verification, remove the custom domain and repeat steps 6–8.

## 9 · Keep .org paused for L3

Leave the stack at `site`. The earlier CloudFront attempts rolled back. Do not deploy the template’s `redirects` stage. Keep the four assigned .org servers, null MX, SPF denial and rejecting DMARC. Do not add a wildcard or web addresses.

The checker reports both .org redirects as **later** when all four servers confirm no web addresses. A failed lookup is inconclusive. A partial address set or unexpected www alias needs investigation. If web addresses appear, the checker still requires IPv4 and IPv6 on both names, trusted certificates and exact redirects. Check with the owner before changing anything.

## 10 · Check the result

Expect **Check** to exit 0 with both .org redirects marked **later** for L3 and .cc marked **later** for L2. Every other line must be right, including .org delegation, mail and the wildcard check. The checker samples an IPv4 address for HTTPS and checks IPv6 records in DNS.

Open [the site](https://agenttales.dev/) and [the www redirect](https://www.agenttales.dev/?from=www) in a private window. Expect the same site with the query intact. The checker requires a single HTTPS 301 from www.agenttales.dev to agenttales.dev keeping `/a%20check/x?y=%2F&z=1` exactly.

## Going back

Use the same template, owner and code. Recover the shell variables from step 2 if needed.

Read the current stage in the same session first. Wait for a completed stack operation before starting. Never advance a stage during rollback. Skip any stages you have already undone.

```sh
aws cloudformation describe-stacks --region us-east-1 --stack-name agenttales-domains \
  --query "Stacks[0].[StackStatus,Parameters[?ParameterKey=='Stage'].ParameterValue | [0]]" --output text
```

1. **Only from `redirects`** repeat the deploy in step 7 to stop both .org redirects. Wait for `UPDATE_COMPLETE` and both .org redirects marked **later**. CloudFront removal can take tens of minutes. Browsers may remember our 301 for an hour.
2. **Only from `site`** repeat just the deploy in step 3 to withdraw site records. Wait for `UPDATE_COMPLETE`, then continue at item 3.
3. **Already at `zones`** or just arrived here? If the repository still has a custom domain, confirm **site records** waiting and allow at least five minutes from confirmed withdrawal for old addresses to expire. Only then remove the custom domain in repository Pages settings. Confirm the original github.io site opens again. Keep profile verification and the TXT. If you stop here the zones still cost money.
4. **Leave Route 53 altogether from `zones`.** Save the TXT name and value while the stack exists. To keep verification, copy the GitHub TXT to Spaceship before switching back. Confirm any records there are safe to reactivate. Restore Spaceship's own servers on each name as in step 0. Confirm in Spaceship and run the bare command from step 0. Wait for the .dev and .org **name servers** lines to say waiting and .cc to say later and another 48 hours for caches. Only then delete the stack. Keep DNSSEC off while using these unsigned zones. Once the 48 hours have passed and Spaceship alone serves the names, restore its default DNSSEC if it hasn't done so automatically.

```sh
aws cloudformation delete-stack --region us-east-1 --stack-name agenttales-domains
aws cloudformation wait stack-delete-complete --region us-east-1 --stack-name agenttales-domains
```

The zones are deliberately retained. In Route 53 → Hosted zones check each against the saved outputs. Remove leftover ACM validation CNAMEs only if unused, investigate any other unexpected records and leave the automatic NS and SOA. Delete each zone manually to stop billing. **Zone deletion is irreversible.** New zones get new servers. If abandoning Pages entirely, remove the verified domain only after all Pages addresses have expired.

## Monthly cost

USD, read 30 December 2026. **Budget $1.50 a month plus DNS queries** at light traffic, before tax and annual Spaceship renewals.

| Item | Monthly cost |
|---|---|
| [Route 53 Standard](https://aws.amazon.com/route53/pricing/) | Three zones at $0.50 each within the first 25. Billed on creation and again on the first of each month, even for a partial month. Deleting within 12 hours waives that zone fee. |
| Standard DNS queries | $0.40 per million for the first billion, billed proportionally. Queries matching CloudFront aliases are free. |
| [Public GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [ACM public certificate](https://aws.amazon.com/certificate-manager/pricing/) | $0 |
| [CloudFront pay as you go](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/) | $0 within the account's shared monthly 1 TB out, 10 million requests and 2 million function runs. Traffic above those amounts costs extra. |

[Pages supports one apex and its www](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages). Route 53 [points to a service](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-to-cloudfront-distribution.html) that must handle HTTPS and send the 301. The unused CloudFront stage includes a [function that preserves the raw query](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/general-helper-methods.html). No distribution is live.

| Other ways | Extra per month at light traffic | Trade-off |
|---|---|---|
| [CloudFront and an S3 website](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/getting-started-cloudfront-overview.html) | Near $0 plus [S3 requests](https://aws.amazon.com/s3/pricing/) | Another resource to manage, still needs CloudFront for HTTPS |
| [CloudFront Free plans](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html) | $0, potentially saves a zone fee per plan | One apex per plan, three free plans per account. Requires two distributions and subscriptions here |
| [Application Load Balancer](https://aws.amazon.com/elasticloadbalancing/pricing/) | From $16.43 at $0.0225 × 730 hours, plus usage and public IPs | Fixed hourly charge |
| More Pages sites | $0 | A page can send the browser elsewhere but cannot issue our server-side 301 |
| [Spaceship forwarding](https://www.spaceship.com/blog/domain-updates/) | $0 | New redirects require Spaceship DNS |
