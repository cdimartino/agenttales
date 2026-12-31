# Working on AgentTales

A local page that shows a project's owner what coding agents finished, what they're doing and what they need. Read [README.md](README.md), then [docs/boards.md](docs/boards.md). [docs/plan.md](docs/plan.md) says what comes next and why.

The work is in cards. `node tools/plan.js show <ID>` prints one. On the Kangentic board, follow [docs/DELIVERY.md](docs/DELIVERY.md).

    tools/check.sh    # must pass. Ask first to run outside the sandbox (docs/DELIVERY.md)
    npm run demo      # look at what you changed, in light and dark, wide and narrow

- `src/boards/` turns each tool's data into one shape. Nothing outside it may know which tool a project uses.
- `src/watch.js` keeps the current picture, `src/shipped.js` finds and copies evidence, `src/answers.js` is the only thing that sends, `src/server.js` serves, `web/` is the page.
- It's a reporter, not a board. Don't add ways to create, arrange, move, assign, approve or merge work, or to start agents. Link to the tool that does it. See [the plan](docs/plan.md#what-it-wont-become).
- Never write to a board's files. Only an explicit `agenttales look share` may add `.agenttales/look/` to a project. Never listen on anything but `127.0.0.1`. Read [SECURITY.md](SECURITY.md) before touching the server or answers.
- No dependencies and no build step.
- After changes to `web/`, `src/` or `examples/`, run `node tools/build-demo.js` and commit `site/demo/` if the demo test asks.
- Tests use made-up boards only. Never send an answer to a real one.
- The name is AgentTales in prose and `agenttales` in commands. It's in `package.json`, the `bin`, the web page, the skill and `~/.agenttales`.
