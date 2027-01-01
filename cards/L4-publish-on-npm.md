---
id: L4
title: Publish on npm
release: 0.3
size: M
needs: L1
owns: package.json, .claude-plugin/plugin.json, CHANGELOG.md, README.md, docs/releasing.md, docs/launch.md, docs/plan.md, docs/open.md, docs/landing-page.md, docs/start-at-login.md, docs/guide/, site/index.html, site/features.html, site/demo/, site/_tools/site.test.js, .github/workflows/published.yml, src/first-run.js, tools/links.js, tools/check-published.js, tools/prepare-public.js, test/first-run.test.js, test/links.test.js, test/package.test.js, test/published.test.js, test/guide.test.js, test/launch.test.js, cards/C6-checks-on-the-homelab.md, cards/L1-go-public.md, cards/L4-publish-on-npm.md
state: open
---
# L4 · Publish on npm

Let anyone run `npx agenttales` from npm. Publish later versions without a stored key. Keep the owner’s actual words in the private section below. The rest is the agents’ reading of the request.

## Build

1. Check the name, npm and GitHub rules. Pack a clean clone of the reviewed public commit. List files and sizes, inspect for private material and test both starts with an empty folder and fresh home.
2. Compare trusted publishing with a stored token and publishing by hand. Prepare the checks and the proposed install instructions locally.
3. Show the owner the list, the words, what is permanent and the steps. Only the owner signs in, handles codes and publishes the first preview. Keep no credentials.
4. Compare the preview byte for byte and test both starts from npm on the Mac and on hosted machines.
5. With approval for each public and account step, set up trusted publishing and release the stable version from a reviewed tag after the owner approves the GitHub run.
6. Include the new README in the release candidate for npm. Keep the public default branch and site unchanged until stable passes. Then publish the approved instructions, keeping a GitHub option for the newest code. Check the guides, skills and live site.

## Done when

- Both `npx agenttales` and `npx agenttales demo` work from a fresh home and empty folder. The version matches the tag.
- The published files match the reviewed list and contain nothing private.
- The package page links to the repository and site and shows where it was built.
- No stored token remains on GitHub, the Mac or in the repository. Token publishing is off if agreed.
- The README, site and guide commands work, checked before and after the change.
- Quote the owner’s approval for each public step in the private notes and list what was not agreed.
- One short page explains the next release and how to withdraw a bad one.
