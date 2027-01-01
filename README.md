# AgentTales

**See what your coding agents finished, what they’re doing and what they need from you.**

[Website][site] · [Try it in your browser][demo] with nothing to install.

AgentTales reads the board you already use and gives each project a page. See what changed for the people who use it, in plain words and pictures. Questions for you come first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/ridgeline-dark.webp">
  <img src="docs/pictures/ridgeline.webp" alt="Ridgeline has eight finished cards and asks when to stop sharing a walker’s location. Choose one of three answers or write your own.">
</picture>

Ridgeline is made up. Here it’s on a Kangentic board, where you can answer from the page. The demo’s own boards are read only.

## Try it

With [Node.js][node] 22.15 or later, run this in a terminal. Allow npx to download AgentTales from npm when prompted.

```sh
npx agenttales demo
```

`demo` opens three made-up projects in your browser. Try Ridgeline, Stockwell and Switchover. Press Ctrl+C in the terminal to stop the demo and remove its projects.

If it closed unexpectedly, clear leftover files in the same terminal environment.

```sh
npx agenttales demo --remove
```

To try the newest code before a release, run `npx --allow-git=root github:cdimartino/agenttales`. This needs Git.

If you already have a copy of the repository, you can also run the demo from its top folder.

```sh
node bin/agenttales.js demo
```

## What it does

- **Waiting for you** brings questions from all your projects together. Where replies are available, type an answer or press a choice to send it.
- **The whole board** shows what’s finished and what’s under way. The page updates as work changes.
- **What was shipped** lets you open a finished card to see the result, from a short explanation to a picture or film.

## Your own projects

Open your boards without a permanent install.

```sh
npx agenttales
```

For the shorter commands below, stop the first copy with Ctrl+C. Install the command once from [npm][npm].

```sh
npm install -g agenttales
agenttales
```

Leave it running. If you skipped installation, replace `agenttales` with `npx agenttales` in each command. In another terminal, open your project folder and follow its guide below. For Backlog.md, Beads, Task Master or your own file, run this once.

```sh
agenttales add
```

[Getting started](docs/guide/getting-started.md) walks through a first project. AgentTales has mostly been tried on Macs.

## Boards it reads

| Board | How to add it | Where your answer goes |
|---|---|---|
| [Kangentic](docs/guide/kangentic.md) | Automatic | To the card’s agent. If the agent can’t resume, check the receipt. |
| [Backlog.md](docs/guide/backlog-md.md) | `agenttales add` | On the task with version 2 or later, except on Windows in a Git project |
| [Beads](docs/guide/beads.md) | `agenttales add` | On the issue. Answering a human question closes it. |
| [Task Master](docs/guide/task-master.md) | `agenttales add` | Read only |
| [GitHub](docs/guide/github.md) Issues and Projects | Add a special folder per repository | Read only |
| [agenttales.json](docs/guide/your-own-file.md) | `agenttales add` | Read only |

## How agents help

AgentTales can find summaries and pictures on its own. Ask your agent to [save the result](docs/guide/what-was-shipped.md) it wants you to see or [make a look for your project](docs/guide/a-look-for-your-project.md).

For Claude Code, install both skills from a checkout of the [AgentTales repository][github]. Keep that folder in place.

```sh
claude plugin marketplace add ./
claude plugin install agenttales@agenttales
```

## Privacy

The page runs on this computer. AgentTales needs no model or account and sends no usage figures. Adding a GitHub repository turns on [checks with GitHub](docs/privacy.md#github). An agent that reads your reply may send it to its provider. [Where each board’s data goes](docs/privacy.md)

## What it won’t become

AgentTales reports on work. Your board stays in charge of creating, arranging, assigning and moving tasks, starting work, approving changes and merging them. Only answers and feedback go back to a board, and only when you press the button.

## Commands after installation

| Command | What happens |
|---|---|
| `agenttales demo` | Open three made-up projects |
| `agenttales demo --remove` | Clear unchanged files from stopped demos |
| `agenttales status` | See the figures in your terminal |
| `agenttales doctor` | Check boards and settings |

[All guides](docs/guide/README.md) · [Start at login](docs/guide/start-at-login.md) · [Troubleshooting](docs/guide/when-something-is-wrong.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT licence](LICENSE)

[Releases][releases] · [Discussions][discussions] · [Report a problem][issues]

[github]: https://github.com/cdimartino/agenttales
[site]: https://agenttales.dev
[demo]: https://agenttales.dev/demo/
[releases]: https://github.com/cdimartino/agenttales/releases
[discussions]: https://github.com/cdimartino/agenttales/discussions
[issues]: https://github.com/cdimartino/agenttales/issues
[npm]: https://www.npmjs.com/package/agenttales
[node]: https://nodejs.org
