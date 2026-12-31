# Show what was shipped

Open a finished card under **What was shipped**. AgentTales looks for a summary and pictures on the card and in related commits. It can pick the wrong picture. The agent that did the work can choose a better one.

## Save the result

On Kangentic, attach `what-was-shipped.md` and the pictures to the card. Otherwise, run this in the project folder. Here, Ridgeline is already on **All boards**, card 1 is finished and the picture is in `pictures`.

```sh
agenttales shipped 1 \
  --say "Maps work offline. Long walks are untried." \
  --show pictures/maps-with-no-signal.png="Choosing an area"
```

```text
Saved for Ridgeline, card 1: a description and 1 file.
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../pictures/guide-dark.webp">
  <img src="../pictures/guide.webp" alt="Maps with no signal shows the chosen area and the saved words “Maps work offline. Long walks are untried.”">
</picture>

With Git you can also run it from a subfolder or worktree. Elsewhere, add `--project <name>` and use the project’s name. Saving again replaces the words. The pictures stay until you supply new ones. A saved result takes precedence over what AgentTales found.

## Ask your agent

For Claude Code, use a checkout of the [AgentTales repository][github] even if you installed the command with npm. Run these from the top of that checkout and keep it in place. Keep the slash after the dot.

```sh
claude plugin marketplace add ./
claude plugin install agenttales@agenttales
```

For [Codex][codex], copy the [show-what-shipped folder](../../skills/show-what-shipped/) into `~/.agents/skills/`. Start a fresh chat.

Or put this in your project’s `AGENTS.md`.

> When a task is done and checked, run `agenttales shipped <card> --say "<what changed>"`. Write two to five plain sentences about what people can do now and what’s untried. Add `--show <file>="<what it shows>"` for each of one to four pictures or a short film if the result is visible. Leave out private details. If you must stop for the owner, end with `Needs you: <one question>`.

See [how to offer choices](../agents.md#offer-choices-when-the-answers-are-clear).

[codex]: https://developers.openai.com/codex/skills/

[github]: https://github.com/cdimartino/agenttales
