# Start AgentTales at login

Use the account you normally work in. Install a lasting copy with `npm install -g agenttales` first. An `npx` download can disappear.

```sh
agenttales login on --dry-run
agenttales login on
agenttales login status
agenttales login off
```

The preview prints the paths, full contents and startup steps without changing anything. Leave out `--dry-run` to print them and go ahead. There's no confirmation prompt. The page starts now and each time you sign in. Open http://localhost:4870 yourself when you want it. No browser opens at login.

To choose a port and turn off answers, use `agenttales login on --port 5123 --read-only`. Use a fixed port from 1 to 65535. Each `on` replaces the previous command's options. Without overrides, the page uses your current settings each time it starts. A read-only setting in your configuration still applies. If another AgentTales is already on that port, it keeps its own settings. The new one waits and checks every 30 seconds until the old one stops.

Here's what `agenttales login status` looks like on a Mac before you turn it on, with an example home folder.

```text
Start at login is off. Turning it on writes these files.
  /Users/lee/Library/LaunchAgents/dev.agenttales.login.plist
  /Users/lee/.agenttales/login/AgentTales
  /Users/lee/.agenttales/login/login.json
```

Use `agenttales login status --json` for scripts. A problem gives exit code 1. Being off is fine.

## Where to look

| System | Startup file for your account |
|---|---|
| macOS | `~/Library/LaunchAgents/dev.agenttales.login.plist` |
| Linux | `~/.config/systemd/user/agenttales.service` and its link in `default.target.wants/` beside it. If set, `XDG_CONFIG_HOME` replaces `~/.config`. |
| Windows | `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\AgentTales.cmd` |

macOS may show a background item notice or ask before a program started at login reads Documents, Desktop or another disk. Check System Settings → General → Login Items if it won't start. Linux needs a working systemd user manager. AgentTales leaves your logout settings alone. On Windows a command window can appear briefly at sign-in.

The rest is in `~/.agenttales/login/` (on Windows, `%USERPROFILE%\.agenttales\login\`).

- `AgentTales` starts the keeper on macOS and Linux. On Windows the startup file does this itself.
- `login.json` records the installation, including paths and options. `state.json` holds the latest status.
- `log.txt` holds dated page output and restart attempts. At 256 KiB the keeper moves it to `log.old.txt`, replacing the previous one. Keep these logs private. They may mention projects and paths.

If you use `AGENTTALES_HOME`, run all three commands with that same folder. Startup also remembers `KANGENTIC_DATA_DIR` and `XDG_CONFIG_HOME` if set. For a separate installation use a different `AGENTTALES_LOGIN_LABEL` throughout. It replaces the startup filename before its extension and changes the folder to `login-<label>`.

## If it stops

One extra Node process, the keeper, watches the page. After a crash it tries again after 1, 5, 15 and 60 seconds. Five failures in ten minutes stop the retries. Check `agenttales login status`, the log and `agenttales doctor`. Fix the cause, for example by choosing a free port, then run `agenttales login on` again with your options. Killing the keeper ends automatic restarts until the next login or another `on`.

Startup tries other common Node locations and an installed AgentTales if the recorded programs move. After moving or updating either one, run `agenttales doctor` from the new copy and repeat `agenttales login on` to record the new paths and use it now.

If the keeper finds an incomplete `config.json` while checking the port, it logs the error and retries on the same schedule. If it gives up, finish editing the file and run `agenttales login on` again with your options.

On Linux, if the service file disappeared, use `agenttales login on` to repair it or `agenttales login off` to remove it. Both commands briefly restore the missing file so systemd can stop the old service and remove its startup link.

## Remove it

Run **`agenttales login off` before deleting your AgentTales folder**. It stops the supervised page and removes the startup files, record, state and both logs. It leaves your settings and any independently started page alone. Check any file it says it left alone.

If the command is gone, use these steps for the default installation.

1. On macOS run `launchctl bootout "gui/$(id -u)/dev.agenttales.login"`. Wait until `launchctl print "gui/$(id -u)/dev.agenttales.login"` reports no service, then remove the plist above.
2. On Linux run `systemctl --user disable --now agenttales.service`, remove the unit above and run `systemctl --user daemon-reload`.
3. On Windows remove the startup file above, then delete `login.json` to signal the keeper to stop. Give it ten seconds.
4. On your system remove the remaining files listed under `login/` and the folder if empty. Check the startup file and script for the “Written by” line before removing them.

A fresh sign-in on macOS and real Linux and Windows sessions still need testing. See [open questions](open.md).
