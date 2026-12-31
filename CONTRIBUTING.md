# Contributing

You need Node 22.15 or later. There's nothing to install and no build step.

```bash
node --test          # everything, in a few seconds
npm run demo         # three made-up projects
```

- The app, browser demo and landing pictures share the three projects in `examples/`. Dates there count days back. Run `node site/_tools/showcase/draw/draw.mjs --check` to compare the art on the original platform with matching Chrome and ffmpeg. Omit `--check` to redraw the results and update the recorded hashes. See [the landing brief](docs/landing-page.md) before changing a project.
- Edit public addresses in [links.json](links.json), run `node tools/links.js`, then check with `node tools/links.js --check` and `node tools/site.js`.
- After changes to `web/`, `src/` or `examples/`, run `node tools/build-demo.js` and commit `site/demo/` if the demo test asks.
- Tests use made-up boards in temporary folders. Never point one at a real board.
- No dependencies. If one seems necessary, open an issue first.
- Words people read are plain and short, in sentence case. Say what happened and what to do next.
- New behaviour needs a test. A visible change needs a picture in the pull request, in light and dark.
- AgentTales reports on work and doesn't manage it, so features that move, assign or approve work belong in the board.
- To support another board, start with [docs/boards.md](docs/boards.md).

GitHub’s machines check pull requests. After the owner reviews and merges a change, the owner’s machines check the latest public `main` again. Never add a `self-hosted` job to an AgentTales workflow.
