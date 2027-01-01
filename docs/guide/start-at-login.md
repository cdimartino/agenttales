# Start at login

[Install AgentTales](getting-started.md) with `npm install -g agenttales`. Stop the terminal copy with Ctrl+C. Preview the files and the steps before changing anything.

```sh
agenttales login on --dry-run
```

## Switch it on

The next command goes ahead without asking again. It starts the page now and when you sign in. Open the address it prints yourself. No browser opens at login.

```sh
agenttales login on
agenttales login status
```

On a Mac, check **System Settings → General → Login Items** if it won’t start. Linux needs a systemd user session. The Mac service has been tested. Fresh sign-ins on macOS, Linux and Windows are untried.

## Switch it off

```sh
agenttales login off
agenttales login status
```

```text
…
Start at login is off. Turning it on writes these files.
…
```

This removes the startup files and keeps your projects and settings. See [file locations and repairs](../start-at-login.md#where-to-look).
