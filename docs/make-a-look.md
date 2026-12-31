# Have a look made

Open a project with a plain page. At the foot, choose **Copy** under **Have a look made**. Paste the whole sentence into your own coding agent. For example, for a page ending in `/p/ridgeline` it might say

> Run `agenttales look start ridgeline` and follow what it prints to make a look for this project in AgentTales.

Use the sentence on your page. It knows how to run your copy of AgentTales. If copying is blocked, the button selects the words for you. Press ⌘C or Ctrl+C.

## Before you paste

Choose an agent you trust with the project. It will see board text, project files and pictures, which can include private questions. Its own service may receive them. AgentTales starts no agent. The work uses your agent’s tokens.

On three made-up projects, each first try took 1½ to 4⅓ minutes. Claude Code and Codex reported about 44,000 to 72,000 new input tokens (including cache writes), 209,000 to 1,064,000 cached reads and 8,000 to 10,000 output tokens per look. Your agent’s settings, rates and number of revisions will affect the cost.

The agent may ask to write in `~/.agenttales/looks/ridgeline/` and run `agenttales look check ridgeline` outside its sandbox. That check opens a temporary, read-only local page in muted Chrome. It puts light and dark pictures at wide and phone widths in the look’s `check/` folder. Without Chrome you get file checks only. Ask to see the four pictures before deciding.

Cover the name. Could you tell which project it is? On the same board with the words replaced, two fresh agents each matched all six looks to their projects. They spotted details like the ticket punch and tide gauge. Check that you can still find your figures and questions at a glance.

## Try it again

Use the sentence you saved or put the address from `agenttales look list` in the example above. Paste it and add what you’d like changed, for example “Keep the hills but make the skyline lower so I see more of the figures.” Starting again saves the previous files in `before/`. The open page updates within a few seconds.

| To do this | Run this with your own project address |
|---|---|
| See the projects and their addresses | `agenttales look list` |
| Return to the plain page | `agenttales look off ridgeline` |
| Bring the look back | `agenttales look on ridgeline` |
| Swap with the previous try | `agenttales look back ridgeline` |
| Add the look to the project | `agenttales look share ridgeline` |

Only **share** writes into the project. It adds `.agenttales/look/` and refuses to replace a different look. Check `notes.md` for private details and confirm you can share every picture and font first. The notes go with the look. Saved tries and check pictures stay here.

For several projects at once, paste “Run `agenttales look start --all` and follow what it prints to make a different look for each project without one in AgentTales.” Each uses tokens. The command skips empty or unreadable boards, projects with a look and any you turned off.

## Ask in your own words

The sentence works without installing a skill. To let an agent recognise the task by name, copy the [make-a-look folder](../skills/make-a-look/) into `~/.claude/skills/` for Claude Code or `~/.agents/skills/` for Codex. Start a fresh chat. Claude Code also gets the skill with the AgentTales plugin. For other agents use their Agent Skills folder. For hand edits see [A look for a project](looks.md).
