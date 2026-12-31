# Have a look made for your project

At the foot of a plain project page, choose **Copy** under **Have a look made**. Paste the sentence into your coding agent. Ask to see the result in light and dark, on a phone and a wide screen.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../site/pictures/look-made-dark.webp">
  <img src="../../site/pictures/look-made.webp" alt="A plain page offers a request to copy to an agent. It asks the agent to run agenttales look start ridgeline.">
</picture>

Choose an agent you trust. Making a look uses its tokens, and its provider may see project files, pictures and private questions. [See what three looks took](../make-a-look.md#before-you-paste).

## Try a different look

Find the project address first. Here’s Ridgeline after an agent has made a look.

```sh
agenttales look list
```

```text
ridgeline (Ridgeline) — a look you had made
…
```

Try the plain page, then bring the look back.

```sh
agenttales look off ridgeline
agenttales look on ridgeline
```

```text
ridgeline is turned off.
ridgeline is on.
```

After a second attempt, swap it with the previous one.

```sh
agenttales look back ridgeline
```

```text
Restored the earlier look. Undo with agenttales look back ridgeline
```

The look stays on your computer. Only **share** copies it into the project. [Check the notes and rights first](../make-a-look.md#try-it-again).
