# GitHub Issues and Projects

AgentTales reads [GitHub Issues and Projects][projects]. GitHub is off until you add a repository. A local clone won’t turn it on. You need the [GitHub command][gh] installed and signed in.

## Choose a repository

Replace `OWNER` and `ridgeline` in both lines with the account and repository from the GitHub address.

```sh
mkdir -p ~/.agenttales/github/OWNER/ridgeline
agenttales add ~/.agenttales/github/OWNER/ridgeline
```

```text
Watching ridgeline (GitHub).
Look for it on All boards in a few seconds. To open the page, run agenttales
```

GitHub sees your internet address and which repository, Project, issues, pull requests and pictures you ask for. AgentTales uses your existing sign-in and sends no code or details of other projects. [What GitHub receives](../privacy.md#what-github-receives)

For Project columns, save the Project’s web address on its own line in `project.txt` inside the new folder. Leave the page open for the first check. If GitHub’s hourly limit is used up, AgentTales tells you when it will try again. Follow a card’s link to reply on GitHub.

## Stop checking

Use the last part of your AgentTales page address in place of `ridgeline`.

```sh
agenttales remove ridgeline
```

Checks stop within half a minute. A request already sent may finish. [Remove saved copies](../privacy.md#stop-checking-and-remove-copies) separately, especially for private repositories.

[gh]: https://cli.github.com
[projects]: https://docs.github.com/en/issues
