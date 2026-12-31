# Use your own file

If your tool can write a file, it can give AgentTales a board. Try this in an empty folder called `ridgeline`. Save it as `agenttales.json`.

```json
{
  "name": "Ridgeline",
  "cards": [
    {
      "id": "1",
      "title": "Maps with no signal",
      "state": "done",
      "finishedAt":
        "2026-12-20T10:00:00Z",
      "summary": "Maps work offline."
    },
    {
      "id": "11",
      "title": "Share where I am",
      "state": "doing",
      "waiting": {
        "text": "When should it stop?"
      }
    }
  ]
}
```

## Check both cards

Run these in the same folder.

```sh
agenttales add
agenttales status
```

```text
Watching ridgeline (agenttales.json).
…
Ridgeline: 1 of 2 done, 1 paused
  For you: Share where I am
```

The question appears on the page. Answer in your own tool. AgentTales only reads this file.

Keep each card’s id when you update it. Use ISO dates like the one above. The files in `examples/` count days ago, which only the demo converts. See [the file format](../boards.md#without-writing-code) to add pictures.
