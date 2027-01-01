# Changelog

## 0.1.0, 1 January 2027

- Run `npx agenttales` or `npx agenttales demo` with Node 22.15 or later. Git is optional.
- The page and terminal suggest the right command for npm or GitHub downloads.

## 0.1.0-rc.0, 1 January 2027

The first version, called Tellboard until 29 December 2026, taken out of the dashboards built for one person's projects in December 2026.

- The website, demo, README and board guides link to each other. The [launch guide](docs/launch.md) covers publishing and undoing each step.
- Try the demo from GitHub with `npx --allow-git=root github:cdimartino/agenttales demo`. Run `npx --allow-git=root github:cdimartino/agenttales` for your own boards. Ctrl+C clears the demo even when npx forwards the interrupt twice.
- The app, browser demo and website share Ridgeline, Stockwell and Switchover. Ctrl+C clears a local demo and `agenttales demo --remove` clears marked leftovers after a crash.
- All boards includes empty and finished projects, explains hidden or unreadable ones, and supports search and sorting
- First-run instructions on the page and in the terminal, a dismissible skill suggestion, and `doctor --report` for sharing counts without project details
- Reads Kangentic, Backlog.md and `agenttales.json`
- One page for all projects and one for each: waiting for you, the whole board, in progress, what was shipped, to come
- Answers and feedback go to Kangentic
- `agenttales shipped`, and a skill that teaches agents to use it
