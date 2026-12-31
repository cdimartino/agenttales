# When something’s wrong

## A project is missing

On **All boards**, clear the search and check **Not shown**. For a hidden board, use the command shown there. For a missing folder, put it back or add its new location using [your board’s guide](README.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../site/pictures/not-shown-dark.webp">
  <img src="../../site/pictures/not-shown.webp" alt="Switchover is hidden. Not shown gives the command to bring it back, agenttales add switchover.">
</picture>

If a board won’t open, check it in its own tool, then run this. Look for the board’s name and any **Next** line.

```sh
agenttales doctor
```

```text
…
OK: Ridgeline (agenttales.json)
…
```

## The page won’t open

If another program has the port, ask for a free one. Open the address printed in the terminal. Ctrl+C stops this copy.

```sh
agenttales --port 0
```

## There’s no answer box

Check [which boards take replies](../../README.md#boards-it-reads). If you opened the page with the following command, answers are off. Stop it with Ctrl+C and start it again with `agenttales`. For a copy that starts at login, [check the startup options](../start-at-login.md).

```sh
agenttales --read-only
```

## Report a problem

The usual checks show project names and paths. To [report a problem][issues], use this shorter report instead. It leaves out names, paths, card contents and original error messages. Read it before pasting it.

```sh
agenttales doctor --report
```

```text
…
Settings fine, port free
…
```

[issues]: https://github.com/cdimartino/agenttales/issues
