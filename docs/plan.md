# Plan

Last changed 30 December 2026.

## What it is

A page for the person whose project it is: what the agents finished, shown and explained, what they're doing, and what they need. AgentTales is a project reporter. The boards start and steer agents, and AgentTales reports on them.

Of the tools we looked at on 29 December 2026, some run agents from a board (Kangentic, Backlog.md, Cline Kanban, Vibe Kanban) and some watch live sessions and their cost (Agents Observe, claude-view). None is built around showing an owner the results. That gap is the reason to make this. It's also narrow: any of those boards could add such a page.

## What it won't become

A board. It won't create, arrange, assign or move work, start or stop agents, or approve and merge changes. Where one of those is needed, it links to the tool that does it.

Two things go back, and only when the owner presses a button: an answer to a question an agent asked, and feedback, which lands in the board's backlog for the owner to deal with there.

## Decisions so far

| Decision | Why |
|---|---|
| Prepare DNS and verify ownership before opening the repository | Cached signatures and delegation can take days. Publish the site addresses only after Pages claims the name. |
| Run the first hosted checks privately within the included allowance | Catch platform failures before anyone tries the public copy. |
| Export reviewed snapshots from the private repository | The board and local service keep following the same source. Bring outside contributions back before the next export. |
| Enable Pages only when the owner sets `SITE_PAGES` to `on` | A first push can run checks without publishing the site. |
| Put npm, releases and discussions under “Where to go next” on Features | Keep the approved front page’s words and layout intact. |
| Set the domain in Pages settings | GitHub ignores a CNAME file when Actions publishes the site. [Domain setup](domains.md) covers verification and HTTPS. |
| Publish a tested version tag directly to npm after approval in GitHub | The owner can review the tag in the protected `npm` environment. [Trusted publishing](releasing.md) avoids a stored key. Staging on npm would require a second approval there. |
| Keep the approved tour’s earlier snapshot. Use all 41 demo cards elsewhere and a local Kangentic stand-in for the answer examples | The tour keeps its approved figures. The file boards show today’s results but cannot take replies. |
| Show the full Ridgeline project on a made-up Kangentic board in the README | Its eight finished cards agree with the demo. A caption explains where replies work. |
| Print command output as text on the features page | Readers can copy, enlarge or listen to it. The tests repeat the commands in a temporary home. |
| Hide a board on the first `remove`, forget an added folder on the second | Owners can recover from hiding the wrong project. Automatically discovered projects still belong to their tool. |
| Bring a board back with `add` by folder, name or the address shown | The same command works the first time and the next. A folder with a board wins, then an exact address, then a unique display name. |
| Remember skill dismissal in this browser | No extra server write. A different browser or the menu window may ask once too. |
| Allow anyone with access to the loopback port to open the page | A sign-in step would change bookmarks and the menu app. Warn people on shared computers about reading and answering. |
| Check Git wherever Backlog.md or Beads starts it. Skip hooks and signing on replies | A board can use another worktree or a submodule. Check each command there. On Windows, Backlog.md gets no Git, so answer in Backlog.md itself for Git projects. Beads gets the safety settings alone there. |
| No model and no account | Everything on the page is already on the board, in Git or in files. The agent that did the work writes the words, in a session already paid for |
| Paste a command with the project address | The brief works even without an installed skill. The board cannot put a name with shell commands into the request |
| A checked look has nothing left to mend | The agent can act on every correction, including those only the browser can see |
| Only an explicit `look share` adds files to the project | Owners can keep looks private. A different look already in the project stays intact |
| An agent makes the looks, and AgentTales doesn't | A look that belongs to a project takes reading that project. The owner asks his own agent, once for each project, so there is still no model or account here |
| Local, read only, one exception | It can see private work. Answers go out only when a person presses the button |
| Use the local Backlog.md command with Git transports blocked and require an already upgraded project | A reply can otherwise fetch from a remote or silently update the project’s instructions and settings |
| Task Master projects are read only | Task Master has no questions or comments, and adding words to a task can start its model |
| GitHub stays off until the owner adds a repository folder under the AgentTales home. The owner names the Project | A Git remote or a file pulled into a project must never turn on network access. The usual `gh` sign-in can read a named public Project even when it cannot list Projects |
| Count Beads epics as cards. A `blocked` issue alone needs no answer. A reply to a human question closes the issue. A human sign-off is its own card. | Epics have their own state. Work may be blocked by other work. Beads frees that work when the owner answers with `bd human respond`. Messages about epics and sign-offs stay comments. A sign-off may ask a little early, because one that stays hidden can stop the whole project. |
| Node, no dependencies, no build step | Agent tools install with `npx` or `npm`. Kangentic's users already have Node. Nothing to audit but this repository |
| Boards behind one small contract | Kangentic had 174 stars that day, Beads 29,949 and Task Master 28,684. Kangentic is where it starts, not the size of the audience |
| No hooks yet | See [agents.md](agents.md#hooks) |
| Free and open source, for good | Chris's choice, 29 December 2026. MIT licence. No paid version, paid features or hosted service |
| The browser demo plays back what the real server said | A static site can serve the app’s page and recorded replies. Calculating the figures again in the browser would let the two drift apart. |
| Give the site the layout of a project page | Visitors see the same green heading, figures and rows they will use in the app. |
| Start with a clone and a Node command | Once the repository is public, the demo can run without a global install or a published npm package. |
| Called AgentTales | Chris's choice, 29 December 2026. The name was free on npm and PyPI, and he has registered agenttales.dev, .org and .cc. The .com is taken. See [G2’s name checks](gates/0.3.md#name-checks) for the register and package searches and their limits |
| A look’s sheet paints named places. AgentTales lays out the page from bounded settings | Five reviews found new ways for layout rules to hide words, pictures or questions. A short table of paint properties lets the browser tests try every combination. |
| Questions, answers, feedback and the live line keep AgentTales’s own colours and type | A familiar form has the same appearance across projects, even if an agent or project supplied the look. B1 compares the pixels. |
| A reporter, not a board | Chris's choice, 29 December 2026. See [What it won't become](#what-it-wont-become) |
| No choice buttons for sign-off, merging or moving a card | Even a “Yes” can look like approval. Give directions and a link where available. Keep the box for a message to the agent |
| Keep small previews where possible. Skip Git-only files over 2 MB unless a PNG can be reduced. | This saves space. Media over 500 KB without a preview, including JPEGs and films, may disappear when the original changes or goes away. Keep manual saves and imports in full. |
| B5 reads the page’s summary every four seconds and runs `agenttales status --json` when the page is down | Both use the same figures. Starting Node every four seconds would cost about 9% of a core in the planning trial |

## Releases

Each one waits for what it has to show, not for a date. The work is in [cards](../cards), which run on a Kangentic board by the rules in [DELIVERY.md](DELIVERY.md). G1 judges 0.2, and G2 judges 0.3 and 0.4 together before anything is public.

### 0.1 · It stands on its own (built)

Three boards, both pages, answers to Kangentic, saving evidence, the skill, a demo, tests.

Not done: tested only on one Mac with Node 26. Answers have been tested against a stand-in for Kangentic, not the real one.

Tried read-only on 14 real Kangentic boards: 388 finished cards, 126 with pictures found automatically. The first look for pictures took 35 seconds in all and made 300 MB of copies. The page is usable meanwhile, but doesn't say that it's still looking.

### 0.2 · Good enough to replace the dashboards it came from

- An answer to a real card, sent by its owner
- Choices offered by the agent as buttons, which send that choice as the answer
- For a sign-off or a move, what to do and a link to the pull request or the board. The old pages have buttons for these, and AgentTales won't
- A page made for each project: its own colours, type, pictures, map of cards and words. The owner's own agent makes it once, with a skill that comes with AgentTales. Without one, a quiet look from the project's name
- Bring over the pictures and words already chosen by hand (438 pieces)
- Start at login, on each system, and a menu bar app that follows the running page, uses `agenttales status --json` at startup if needed and shows pages in its own window, with no browser around them

**Shown by:** the old pages stay closed for a week and nothing is missed.

### 0.3 · Someone else can install it

- Run from GitHub with `npx github:cdimartino/agenttales`. After the later npm publication, use the shorter command and build registry releases from a GitHub tag
- Tests pass on Windows and Linux, with Node 22 and 24
- First run explains itself when no board is found
- Automatic pictures: fewer wrong ones. Measure on the 438 hand-chosen pieces first
- Say while it's still looking for pictures, and keep the copies smaller
- An outside look at SECURITY.md and the code behind it

**Shown by:** five people who have never seen it get to their own project in five minutes, without help.

### The site: agenttales.dev

Built beside 0.2 to 0.4 and opened with them.

- A landing page that shows what AgentTales does before it asks for anything: a true picture, the command to copy, what was shipped, waiting for you, the boards, how agents help, privacy, what it won't become, common questions
- A second page with every feature, each with an example: a picture, a short film or real output
- The demo, running in the browser with nothing to install
- Links between the site, GitHub, the live demo, the guides, releases, issues and each board's own site, kept in one list. Add the npm links after registry publication
- L1 serves agenttales.dev and redirects its www name over HTTPS, keeping the path and query. Both .org redirects are paused for L3. L2 covers .cc and its www after a separate DNSSEC wait. See [the DNS guide](domains.md)
- Plain HTML on GitHub Pages. The public site counts visits without cookies. The app collects no usage data. No sign-up or price. Only made-up projects in the pictures

**Shown by:** every feature is on the site with an example, every sentence is true of what can be installed that day, and every link works.

### 0.4 · More boards

1. **Beads** and **Task Master**, by size of audience
2. **GitHub Issues and Projects**, which also covers agents that work from issues
3. **Linear**, later and if people ask. It needs a key and the internet, so it changes the privacy promise for whoever turns it on
4. Answers for Backlog.md

**Shown by:** somebody outside the project adds a board using only docs/boards.md.

### 1.0 · A promise

The board contract, the commands and `agenttales.json` stop changing without warning. A signed menu bar app for macOS.

## Risks

- **Kangentic changes its database.** We read its private tables, which it never promised to keep. Tests catch it late, users catch it first. The mend is a supported way to read a board, which means asking the Kangentic project for one.
- **Agents don't save evidence.** Then the page is only a list of titles. Measure how many finished cards have real words and pictures after a month of the rule.
- **A board makes its own version.** Stay useful to people with more than one board.
- **It sends words to agents that can change code.** One hole matters more than any feature. Keep the sending part small and separate.
- **Private work in pictures.** Copies stay on one computer. Sharing a page with others would need its own design, and isn't planned.

## Launch decisions

The public repository opened under `cdimartino` on 31 December 2026 with fresh history. The owner approved the [Route 53 costs](domains.md#monthly-cost) and switched .dev and .org. Keep the stack at `site`. Check .org delegation and mail while the web redirects wait. Leave .cc at Spaceship for L2.

The first site launch uses `npx github:cdimartino/agenttales` directly from public GitHub. Keep npm publication separate until the owner has an account and the registry release has been tested.

## For the owner to decide

Whether to ask Kangentic for a supported way to read boards.
