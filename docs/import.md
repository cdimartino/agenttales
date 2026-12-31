# Bring in work chosen by hand

If you already picked the words and pictures for finished cards, you can take them with you. Point AgentTales at the folder holding the JSON files. Start with a preview.

```sh
agenttales import ./shipped
```

Read the counts under each project. Check the card numbers and reasons under **Left out**, and the names under **Files left out**. A file can be left out even when the words for its card come through. The preview changes nothing. To copy what you saw, run the same command with `--yes`.

```sh
agenttales import ./shipped --yes
```

The command reads the folder again each time. Use a stable copy if the old dashboard is still writing. For a first import, let AgentTales finish looking for pictures or quit it first so the two aren't saving the same cards at once.

## Make a folder

Use one JSON file per project and a folder of the same name beside it. In this example the board already has cards 1, 2 and 3.

```text
shipped/
  ridgeline.json
  ridgeline/
    maps-with-no-signal.png
```

Put this in `ridgeline.json`. Only the first picture is needed.

```json
{
  "1": {
    "text": "The map works offline.\nPick an area before you set out.",
    "pics": [
      {
        "file": "maps-with-no-signal.png",
        "title": "Offline maps",
        "say": "Choosing an area to download",
        "w": 1280,
        "h": 800,
        "still": "small.jpg"
      }
    ],
    "links": [{ "label": "Notes", "href": "https://example.org/maps" }],
    "at": "2026-12-15T12:00:00Z",
    "auto": false
  },
  "2": { "pics": [] },
  "3": { "auto": true, "pics": [] }
}
```

Two choices come through. Card 1 gets the words and picture. Card 2 keeps a deliberate choice of no pictures. AgentTales can still show the board's summary. Card 3 was filled in automatically, so AgentTales leaves it alone and can look for its own pictures.

| Field | What happens |
|---|---|
| Card number or ID | Use a different key for each card. Exact spelling wins, then a unique match ignoring case. Unfinished cards appear when done. Missing or dropped cards stay out. |
| `text` | Optional plain words. Newlines survive. Extra spaces and control characters are removed. Up to 4,000 characters. Without words the existing description stays. |
| `pics` | Optional list in display order. Each item needs a `file` path relative to the project's picture folder. Use forward slashes for subfolders. |
| `title`, `say` | Optional short and long captions, joined with a dash. |
| `w`, `h`, `still` | Ignored. AgentTales reads dimensions where it can and never opens the old thumbnail. |
| `links`, `at` | The board supplies links and finish dates. The preview counts old links missing from the board. |
| `auto` | Use `true` for automatic picks. Omit it or use `false` for a choice made by hand. |

## Match the names

AgentTales compares the filename without `.json` to project names, slugs and folder names, ignoring case, punctuation and spaces. It needs one match. When a name has changed, give the file's old name on the left and the exact project name or slug from the preview on the right. Keep the pictures under the old name.

```sh
agenttales import ./shipped --as ridgeline=hill-maps
```

Repeat `--as` for other files and keep those options when adding `--yes`. Two files pointing to one project are both skipped. To add a board first, see [Boards](boards.md).

## What can come through

- Only visible `*.json` files directly in the folder, each a JSON object up to 10 MB.
- Pictures, films and sounds up to 100 MB each. PNG, JPEG (.jpg or .jpeg), GIF, WebP, AVIF, MP4, MOV, WebM, MP3, FLAC and WAV are accepted. The first bytes must fit the extension. This check cannot tell if the whole file will play.
- Use ordinary files. Absolute paths, `..`, backslashes, drive letters, symbolic links and hard-linked files are refused. SVG can carry scripts. Save it as a PNG and update `file` before trying again.
- On a first import, good pictures and words survive a bad picture. If all pictures fail and there are no words, the card stays out. If a later import has file errors and would replace a choice with pictures, AgentTales keeps the previous import. Fix the files and try again. To choose no pictures, give an empty list.

## Try it separately or undo it

In a shell on macOS or Linux, try a fresh home in a subshell. The last line returns you to your usual settings. The temporary folder remains for inspection.

```sh
(
  AGENTTALES_HOME=$(mktemp -d) || exit 1
  export AGENTTALES_HOME
  echo "$AGENTTALES_HOME"
  agenttales import ./shipped
  agenttales import ./shipped --yes
)
```

A new home has no saved project settings. Use `agenttales add /path/to/project` inside the parentheses for a board that needs adding.

An import replaces automatic picks. Anything saved with `agenttales shipped` wins, even if saved before the import. Repeating an import leaves unchanged choices alone, restores missing copies and updates edited choices. Removing a card from the source doesn't remove its copy.

AgentTales leaves the source and boards alone. In your usual home, back up `~/.agenttales/shipped` before importing. To undo, quit AgentTales and restore that folder, or move it aside if it didn't exist before. This also rolls back later saves in that folder. Older copies can remain on disk after a choice changes.
