# Getting started

You need [Node.js][node] 22.15 or later and a copy of this repository. These commands use a Mac or Linux terminal. Start in the folder that contains `package.json`.

## Try three projects

```sh
npm install -g .
agenttales demo
```

```text
…
AgentTales is at http://localhost:4870, showing 3 projects. Press Ctrl+C to stop it.
…
```

Keep the folder where it is. The install links to it. The port number varies. If the page doesn’t open, use the address printed in your terminal.

On **All boards**, choose Ridgeline. Read the question about sharing a walker’s location, then open **What was shipped** to see how maps work offline. Try Stockwell and Switchover too. The demo uses made-up data.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../site/pictures/projects-dark.webp">
  <img src="../../site/pictures/projects.webp" alt="Two questions come first, above the bars for Stockwell, Ridgeline and Switchover. Six cards are in progress and twenty are finished.">
</picture>

Press Ctrl+C in the terminal to stop the demo and remove its projects. If it closed unexpectedly, clear leftovers in the same terminal environment. The output below is for a clean stop.

```sh
agenttales demo --remove
```

```text
There is no demo to remove.
```

## See your own project

```sh
agenttales
```

Leave it running. Kangentic projects appear automatically. For another board, follow [its guide](README.md). For example, in a second terminal in a folder containing [this sample file](your-own-file.md), run this once.

```sh
agenttales add
```

```text
Watching ridgeline (agenttales.json).
Look for it on All boards in a few seconds. To open the page, run agenttales
```

Use **All boards** to find a project or a question. Open a project to see what’s under way and what’s finished. Press Ctrl+C in the first terminal when you’re done.

## Hide a project or bring it back

Use the last part of the project’s page address. For Ridgeline, try these one at a time.

```sh
agenttales remove ridgeline
agenttales add ridgeline
```

```text
Ridgeline is hidden. Nothing in the project was changed. Bring it back with agenttales add ridgeline
To forget its folder, run agenttales remove ridgeline
Showing Ridgeline again.
Look for it on All boards in a few seconds. To open the page, run agenttales
```

## Remove your settings

If you [start at login](start-at-login.md), switch that off first.

```sh
agenttales login off
```

Stop any copy running in a terminal. If you’re sure you no longer need your saved results, looks or settings, delete `~/.agenttales`. This leaves your project files alone, including any shared look in `.agenttales/look/`. Clear site data for each local address you used in your browser to remove drafts and preferences. Messages already sent remain on their boards.

For a global npm install, remove the command too.

```sh
npm uninstall -g agenttales
```

Remove any skills you copied separately. Keep the repository until you no longer need it.

[node]: https://nodejs.org
