# AgentTales in the Mac menu bar

The number beside the checklist counts cards waiting for you. Pick a project to open its page, or choose **All projects**. Each page remembers its own window. Drag the strip at the top to move it. Use ⌘[ to go back, ⌘R to reload and ⌘W to close. Closing the last window leaves the menu running.

## Try the demo

On macOS 15 or later, use a copy of this repository with [Node][node] 22.15 or later and Apple's Command Line Tools (`xcode-select --install`). From the repository root run

```sh
menubar/build.sh --demo
```

This builds the app and opens the menu with three made-up projects on a temporary port. Choose **Quit AgentTales** when you're done. To build without opening anything, run `menubar/build.sh`. The result is `menubar/build/AgentTales.app`.

## Keep it

Run `menubar/build.sh install` to put the app in `~/Applications` and open it. Choose **Open at login** to start it at sign-in. If macOS asks for approval, use System Settings → General → Login Items. You can turn it off in the same menu. If you already use `agenttales login on`, keep that setting if you want the page to stay up after you quit the menu.

Keep the repository where you built the app. The app remembers the paths of Node and this copy of AgentTales. If either moves, it checks common installation folders. To update the app or change those paths, get the latest code and run the install command again. The project list updates automatically. The app downloads no software.

This is **unsigned for distribution**. The build adds the local signature Apple silicon needs. It has no Developer ID or notarization. A local build should open normally. macOS can ask again for folder access after a rebuild. A downloaded copy may be blocked until you allow it under System Settings → Privacy & Security. Only allow software you trust. We haven't tried moving it to another Mac.

To remove the app, turn off **Open at login**, quit and move the app to the Trash. Window positions live in macOS preferences for `dev.agenttales.menubar`. WebKit keeps page data, including drafts, by local address and port. Removing the app leaves those and your AgentTales settings alone.

## How it finds your page

The app uses the port in `~/.agenttales/config.json` (or `$AGENTTALES_HOME/config.json`), otherwise 4870. For another local page, run the executable with an explicit address, for example

```sh
menubar/build/AgentTales.app/Contents/MacOS/AgentTales --url http://127.0.0.1:5800
```

It reads the same local summary as the page every four seconds while the screen is awake. If nothing answers for five seconds at launch, or thirty seconds after losing a page, it runs `agenttales status --json` for the list and checks `agenttales login status --json`. It leaves startup to an enabled login service unless you requested a different port. Otherwise it starts AgentTales itself, without opening a browser. Five failed starts in ten minutes bring up **Try again**. Even if the launcher is missing, the menu keeps checking the address. Quitting stops only the server it started.

Only HTTP pages on this AgentTales port at 127.0.0.1 or localhost stay in the window. Web links elsewhere open in your usual browser when pressed. Other schemes are ignored. The page handles answers just as in a browser. The menu never reads the answer key.

## Check a build

```sh
menubar/build.sh --check
AGENTTALES_SCREEN="Spare display" AGENTTALES_TRY_MENUBAR=1 node --test menubar/app.test.js menubar/window.test.js
```

Set the screen name to a spare display. Without a match the check uses a secondary display or positions windows off screen. The timing check uses muted headless Chrome. The window check opens WebKit behind other windows, saves snapshots to `menubar/build/pictures/`, uses the system clipboard briefly and restores its contents. It sends only to a local stand-in. The check bundle uses a temporary website store. macOS can still leave folders named `dev.agenttales.menubar.check` in `~/Library/WebKit`, `~/Library/Caches` and `~/Library/HTTPStorages`, plus `~/Library/Preferences/dev.agenttales.menubar.check.plist`. You can remove those check files after the tests finish.

Run `AGENTTALES_TRY_MENUBAR_LOGIN=1 node --test --test-name-pattern=register menubar/window.test.js` separately to register and immediately unregister the check app. macOS may show a notice.

For a reproducible memory check, run `menubar/build.sh --check-optimized` to compile both apps with `-O`. The ordinary `--check` uses `-Onone` for the check app. Run `AGENTTALES_SCREEN="Spare display" node menubar/idle.js` alone for about 90 seconds. It counts the app and surviving WebKit helpers that appeared while opening two pages. Other WebKit launches during the check can inflate the figure. The Node server is measured separately.

For scripts, add `--list` to the executable for one JSON summary or `--follow` to see changes. Both run without a window and accept `--demo`.

[node]: https://nodejs.org
