# Release AgentTales

Use the [public repository][github] for releases. Get the owner’s approval before pushing, changing settings or publishing. Never push the private history.

## The next release

1. Pick an unused stable version, for example `0.1.1`. Match it in `package.json`, `.claude-plugin/plugin.json` and the first dated [changelog](../CHANGELOG.md) heading. Check the README that npm will display. Run `tools/check.sh` and commit the reviewed change.
2. Follow [Later snapshots](launch.md#2--repository) to export to the clean public copy. Stop if its remote has moved. After staging, create a new branch with `git switch -c release-0.1.1` in the public copy. Review the staged diff for private material, commit on that branch and run the checks there too. Leave main unchanged. Run `npm pack --json` on the reviewed release branch. Inspect every path, size and media file. Keep the tarball outside the checkout for comparison.
3. Push only that release branch. Run **Actions → Test** on that branch. Wait for all nine jobs. Confirm the protected `npm` environment still requires owner review, the [trusted publisher](launch.md#4--npm) matches and `NPM_RELEASES` is `on`.
4. In the public copy tag that exact commit with `git tag v0.1.1 COMMIT` and push only `git push --no-follow-tags origin refs/tags/v0.1.1`. Under **Actions → Release**, check the commit and tag after the tests pass. The owner approves the `npm` deployment. The hosted job publishes directly with provenance and no stored key. Staging on npm would require an additional approval there.
5. Run `node tools/check-published.js 0.1.1 --same-as FILE.tgz` with the saved pack. Expect matching files, `latest` at that version and both plain starts. Run **Actions → Published** with the same version. Check all five jobs, the links on [npm][npm] and the build record back to the tag. Fetch and confirm public main has not moved. Only then fast-forward it to the tested tag, push, verify Test and Site and post the dated GitHub release notes.

## npm approval and the placeholder

With **Allow npm publish** enabled, the [trusted publisher](https://docs.npmjs.com/trusted-publishers/) can publish directly after the GitHub approval. Leave dist-tag management off. npm always permits staging, but the workflow runs `npm publish`. Only the [staged route](https://docs.npmjs.com/staged-publishing/) adds another approval on npm.

Leave `0.0.0-stage` alone. npm created it to reserve the name. It has no command, and neither `latest` nor `next` selects it. Deprecation or removal would not improve ordinary installs. Verify the tags with `npm view agenttales dist-tags`.

## Stop or withdraw

Before publication, cancel pending runs, unset `NPM_RELEASES` and remove the trust if needed. Check npm before retrying. Never move a released tag.

For a bad version the owner can run `npm deprecate agenttales@0.1.1 "Use 0.1.0 while we prepare a fix"` and, if safe, `npm dist-tag add agenttales@0.1.0 latest`. Substitute the actual bad and known-good versions. Verify `npm view agenttales dist-tags` and publish a fix under a new number. Sign out after any manual change.

[Removal rules](https://docs.npmjs.com/policies/unpublish/) require no dependent packages. After 72 hours the package must also have one maintainer and fewer than 300 downloads in the last week. If eligible, the owner can run `npm unpublish agenttales@0.1.1` for that version alone. Removing all versions blocks publication for 24 hours. No released version number can ever be reused. Copies may survive removal.

[github]: https://github.com/cdimartino/agenttales
[npm]: https://www.npmjs.com/package/agenttales
