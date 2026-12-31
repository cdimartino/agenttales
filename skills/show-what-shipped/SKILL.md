---
name: show-what-shipped
description: Save plain words and pictures of what a finished task delivered, so the project's owner can see what changed for the people who use it. Use when finishing a card, task or issue in a project watched by AgentTales, or when asked to show, record or explain what was shipped.
license: MIT
---

# Show what shipped

Show the project's owner what changed for the people who use it. When a task is done and checked, save the result on its AgentTales page before you hand it on.

1. **Words, always.** Two to five plain sentences: what is different now, what the owner would notice, and anything unfinished or that nobody has tried. No file names, test counts or commit ids.
2. **Pictures or film, if the result can be seen.** One to four, of the finished result itself. Not a mock-up, an earlier state or a test page. Reuse captures you already made. Open each one and look at it first.
3. **Nothing private.** No real messages, personal details, keys or addresses in the words or the pictures.

## Save it

Use the first of these that works:

- **The card takes attachments** (Kangentic: `kangentic_update_task` with `attachments`). Attach the words as `what-was-shipped.md`, and each picture under a name that says what it shows, like `maps-with-no-signal.png`.
- **Otherwise, use the command**, from the project folder. With Git you can also run it in a subfolder or worktree.

      agenttales shipped 42 --say "Download a map before a walk and it works without a signal. Nobody has tried it on a long walk yet." --show maps-with-no-signal.png="Choosing an area to download"

  `42` is the card's id. `--say-file notes.md` takes longer words from a file. Saving again replaces the words, and the pictures if you give new ones.

If neither works, put the words in your final reply and say that they couldn't be saved. Don't commit these files to the project, and don't hold up the task for them.

## If you have to stop for the owner

End your reply with one line, after everything they need to decide:

    Needs you: <one question they can answer in a sentence>

AgentTales shows that line at the top of its page. Say above it what you recommend and what waiting costs.

Explain your recommendation and the cost of waiting above `Choices:`. When there are two to six clear answers, put them immediately before the final question. `Needs owner:` works too.

    Choices:
    - Radio (recommended)
    - Infrared

    Needs you: Radio or infrared?

Write each answer on one line of up to 200 characters. Make it stand alone because pressing it sends those words as the whole answer. Name the option itself. AgentTales hides the whole list if an item is just “Yes”, “No”, “OK” or “Go ahead”, or starts with a reply followed by punctuation, like “Yes, go ahead”. Mark at most one with `(recommended)`. Leave the list out if the choices are unclear. For pull requests, approval, merging or moving a card, give a link and say what to look at there. Never offer those actions as choices.
