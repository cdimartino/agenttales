# What AgentTales needs from agents

Nothing, to work. It reads the board and makes no use of a model. Agents can make its pages better in two ways.

## Add the skill

[Install both skills in Claude Code or copy the shipping skill into Codex](guide/what-was-shipped.md#ask-your-agent). For Codex, copy [make-a-look](../skills/make-a-look/) into the same folder if you want both.

## 1. Save what was delivered

Without help, a finished card shows the board's own summary, and pictures that were attached to it or added by its commits. Those are picked by their names, so some will be wrong.

An agent can do better at the end of its task, when it knows what it made. Either of these works:

- **Attach files to the card**, if the board allows it: `what-was-shipped.md` with a few plain sentences, and pictures named for what they show.
- **Run `agenttales shipped <card>`** with `--say` and `--show`. It works in an agent's git worktree, and copies the files so that nothing is lost when the worktree goes.

The [show-what-shipped skill](../skills/show-what-shipped/SKILL.md) explains both to the agent. On a board that gives each column instructions, put a line there too: a skill is a hint, an instruction is a rule.

What `agenttales shipped` saved wins over what was found.

## 2. Say when it's stuck on you

A card is shown under *Waiting for you* when its agent has stopped and one of these is true:

- its last message has a line starting `Needs you:` (or `Needs owner:`, `Needs input:`)
- its last message ends with a question
- the card is in a column called Sign-off, Waiting, Blocked, Approval, or Needs something

On Kangentic, a final marker such as `SAMPLE_PLAN_PENDING` asks for plan approval. A label starting with “waiting” also works, even in To Do. Use `waiting for Ann` for a person and `waiting for #12` for another card. Only the first asks the owner. Put the request under `## Waiting` or start a paragraph with `**Waiting for Ann:**`. Remove the label when settled. A working agent, a finished card and a draft never ask.

A plan or waiting label gives directions without choice buttons. The page shows up to two links near the end of the agent’s message, labelled with the destination. Use HTTPS, or HTTP on localhost or 127.0.0.1.

### Offer choices when the answers are clear

Explain your recommendation and the cost of waiting above `Choices:`. Put a list immediately before the final question. `Needs owner:` works the same way as `Needs you:`.

    Choices:
    - Radio (recommended)
    - Infrared

    Needs you: Radio or infrared?

Give two to six distinct answers, each on one line of up to 200 characters. Mark at most one with `(recommended)`. Pressing a choice sends its words immediately, without the marker. Each answer should make sense on its own. Name the option itself. AgentTales hides the whole list if an item is just “Yes”, “No”, “OK” or “Go ahead”, or starts with a reply followed by punctuation, like “Yes, go ahead”. Leave the list out when the answers are unclear. The owner can always write other words on a board that takes answers.

For pull requests, sign-off, merging or moving a card, say what needs attention and give the link. Leave out the choices. A card in Sign-off shows what to do and links to its pull request when available. Kangentic has no direct link to a card, so the page also gives its number.

## Asking on Backlog.md

With Backlog.md 2 or later, ask on the task. In Bash or Zsh, use real line breaks or this quoting style.

```bash
backlog task ask TASK-1 $'Which one?\n\nChoices:\n- Radio (recommended)\n- Infrared'
```

AgentTales shows the first open question. Read the answer with `backlog task view TASK-1` when you return. No agent starts automatically. On a task marked Blocked without a question, the reply becomes a comment. Feedback becomes a draft.

## Hooks

AgentTales installs no hooks. They'd be needed for things it can't see by reading a board, and each has a cost:

| Hook | What it would add | Why it isn't here yet |
|---|---|---|
| Claude Code `Notification`, Codex equivalents | Know at once when an agent asks for permission | Kangentic already records this. Needed for agents run outside a board |
| Claude Code `Stop` or `TaskCompleted` | Remind an agent that finished without saving what it shipped | It can send an agent round again, which costs tokens. An instruction on the board does the same for less |
| `SessionStart` | Show sessions that have no card | Would make this a session monitor, which other tools do well |

## Models

There's no model in AgentTales and no provider to set up. The words come from the agent that did the work, in its own session, so they cost a few hundred tokens of a subscription you already have. If a later version offers to write missing summaries, it will be off by default and use an agent already installed on your computer.
