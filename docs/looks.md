# A look for a project

You can [ask your coding agent to make the look](make-a-look.md) in one sentence.

Open the project and copy the end of its address. For `/p/ridgeline`, put
`look.json` in `~/.agenttales/looks/ridgeline/`. If you use `AGENTTALES_HOME`,
start there instead of `~/.agenttales`. Save the file as UTF-8, with or
without a byte order mark. The open page changes within a few seconds.

```json
{
  "colours": {
    "light": {"top": "#144455", "top-ink": "#fff"},
    "dark": {"top": "#132641", "top-ink": "#fff6d7"}
  },
  "type": {"head": "serif"},
  "map": {"shape": "track", "label": "number", "size": 44},
  "frames": "print",
  "bands": ["now"],
  "words": {"map": "On the water", "shipped": "Reached the far bank"}
}
```

For a shared look, put the same files in the project's `.agenttales/look/`.
Your own settings file wins as a whole. An empty file called `off` in your
own folder turns both off. Remove it to turn them back on. A missing or
unreadable look gets a steady colour and pattern derived from the project
key. The list of projects shows a small sample without loading the sheet or fonts.
Three state colours sit on the project's page colour. If the map uses a
different background, the sample gets an edge that reads on its own paper.

## What you can change

Everything is optional. Try one setting at a time. Open *Changes to this look*
at the foot of the page for things AgentTales changed or left out.

| Setting | Choices |
|---|---|
| `name`, `about` | Display name up to 60 characters and a line up to 240. The address stays the same. |
| `links` | Up to six objects like `{"label":"Guide","url":"https://example.com/guide"}`. Up to 40 characters for a label and 2,048 for an HTTP or HTTPS address. The reader chooses whether to open it. |
| `scheme` | `both` follows the device. Use `light` or `dark` to fix the dressed parts to one scheme. The forms and status keep the device scheme. |
| `colours` | A `light` and a `dark` object. With only one, AgentTales reverses the lightness of each supplied colour in OKLab and checks the new palette for contrast. Use `#rgb` or `#rrggbb`. |
| `type` | Give `head`, `body` and `figures` a local font filename or choose `sans`, `serif`, `rounded`, `mono`, `slab` or `narrow`. The device supplies the nearest type. |
| `top` | For example `{"picture":"day.svg","dark":"dusk.svg","place":"behind","height":280,"focus":"50% 70%"}`. Pick `above`, `beside` or `behind`. Height in pixels from 120 to 320. The last two keep the picture in its own column on the right. `behind` fades its left edge. Below 900 pixels both move above the words. At 760 and below the picture is at most 200 high. Focus is two whole percentages. |
| `mark`, `backdrop` | A small picture on the project list and beside marked headings, and a picture behind the wall of cards. |
| `headings` | For section titles set `style` to `plain`, `label` (a framed box), `line` (underlined) or `mark` (with your small picture). Give `spacing` in whole pixels and `tilt` in whole degrees, each 0 to 2. For both the project name and section titles use `size` of `normal` or `large` and `weight` of 400 to 900 in hundreds. |
| `movement` | Use `none`, `drift` for the top picture or `bob` for heading marks. They move two pixels in three seconds. Choose *Stop the movement* at the foot of the page or reduce motion on the device to stop both. |
| `map` | Pick a `shape` of `cells`, `tiles`, `comb`, `wall`, `rack` or `track`. Set `size` from 24 to 64 pixels and `label` to `none`, `number` or `title`. Use `gap` of `close`, `normal` or `wide`. For cells and walls, `cut` can be `plain` or `slant`. Titles fit on one line. At 480 pixels wide or less they get two lines in a card at least 66 pixels high. Tiles drop their stitching to make room. Above 120 cards titles become numbers. Focus a card to see its full name. |
| `drawings` | Give any state a picture, for example `{"done":"peak.svg","todo":"path.svg"}`. Use small marks on transparent backgrounds. |
| `frames` | `plain`, `card`, `print`, `tape`, `screen` or `tag` for finished pieces. |
| `bands`, `words` | List the sections to give a separate colour. Give each a heading of up to 40 characters. Both use `map`, `now`, `shipped` and `next`. |

Use one line of ordinary text. You can use a zero-width joiner (U+200D)
or non-joiner (U+200C) where the spelling needs it. Leave out other
control and direction characters. Avoid words reserved for the page,
including waiting, need you, needs you, question, answer, reply here,
send, feedback and AgentTales. Keep Latin letters separate from Greek,
Cyrillic, Cherokee, Armenian, Lisu and Coptic letters within a word.
Separate words may use different alphabets. The check for reserved words
ignores accents and invisible characters and reads ɡ as g, ɑ as a, and ı
and ɩ as i. Names, descriptions, headings and link labels that pass keep
their original spelling.

A letter can carry several marks, such as a vowel and a tone. The reader
skips a field and names it in *Changes to this look* if it finds a
repeated mark, a mark it recognises as incompatible with the letter, or
too many marks on one letter. A joiner does not restart the count. The
usual limit is three, counting accents already in the letter. Arabic
allows four. Some scripts, including Burmese, Hebrew and Telugu, allow
six. See the [script list](../src/words.js).

### Colours

Use `ink`, `soft` and `link` on `page` and `panel`, `line` for dividers,
`top-ink` on `top`, `band-ink` on `band` and `on-accent` on `accent`.
Use `title` for the project name on `top` and `label-ink` on `label` for
framed headings. They default to `top-ink`, `on-accent` and `accent`, respectively.

The five card colours are `done`, `doing`, `waiting`, `todo` and `planned`.
For `done` try a list of up to five colours, for example
`["#136557","#734286","#963520"]`. Finished cards take turns and the
key shows the first. Each has to stand apart from every other state.
The page adds a stripe, question mark, edge or dashes so colour is only one clue.
A planned card keeps a solid border when a dashed one would be hard to see.

Words need 4.5 to 1 against their paper. AgentTales adjusts lightness or
gives them a solid background. Cards need 3 to 1 against the map, including
on a band. A faint fill gets a two-pixel edge. Flat fills need 0.15 distance in
OKLab so the painted cards can keep at least 0.10 after stripes and edges. If adjusting lightness fails, the plain set takes over.
Text on cards gets whichever reads better of black and white.

The page checks the surface behind each row, including its group and any
wall picture. It can remove a picture or put the section colour behind a
row. Set card colours in `look.json`. The tests hide cards without moving
anything and measure each state against the pixels underneath. At least
as many pixels as the width plus the height must stand out, with at least
a twelfth of that count in each quarter. A 20 by 20 grid compares matching
points where both cards are painted.

Before showing state drawings, the browser samples each one on a 20 by 20
canvas. Leave at least 70% clear, counting partial transparency. With the
drawings over the fills, the mean distance between different states must
stay at least 0.10 in OKLab. The page checks each finished colour against
the other states. Finished colours may match one another. If any drawing
fails, the map keeps its plain state colours and explains why.

### Files

Keep everything in one folder. Use letters A–Z or a–z, digits, underscores
and hyphens, up to 80 characters before the dot, with a lower-case suffix.
Your AgentTales home and the project root may themselves be links.
Use plain folders and files below them, including `looks` in your home and
`.agenttales` in the project. Keep to 40 entries and 4 MB of files read.
The limits are 32 KB for settings, 64 KB for the sheet, 600 KB per font
(`.woff2`, `.woff`, `.ttf`, `.otf`), and 1.5 MB and 12 million pixels per
still picture (`.png`, `.jpg`, `.webp`).

For distinct heading weights, choose a variable font whose weight range
includes the values you want. A single-weight file may look the same at
several settings. The page checks a heading font at the requested weight
and at 700, which the smaller titles use.

A font must draw distinct letters and leave room for them side by side.
The page samples words and digits at several sizes, including 16 pixels
for body text. It also checks individual letters at 32 pixels.
If their width or ink height falls outside the checks, the page explains
why it kept system type.

A drawing (`.svg`) can have 200 KB, 4,000 units of drawing work and 32 levels. Use
`svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath title desc`.
Use plain geometry, transforms, hex colours, opacity, strokes and gradient
stops. References must be local like `url(#sky)`. Draw shapes directly.
Keep coordinates within ±10,000. Clip only individual shapes outside a
`clipPath`. Put `stroke-dasharray` directly on a path using only straight
absolute commands (`M L H V Z`). Use up to 16 numbers, each at least 1.
The reader estimates the number of dashes by doubling the sum of absolute
coordinates and dividing by the shortest step, rounded up per path. Keep
the total at or below 12,000.

Count one unit per element, one extra for each `stroke` or `opacity`
attribute and one per eight numbers in a path or list of points. Each use
of a clip adds the cost of all shapes in clip definitions again.
A picture in `drawings` or
`look.css` may appear on every card. Keep those SVGs to 256 units and
1,000 estimated dashes.

Leave out XML declarations, comments, entities, styles, scripts, animation
and `use`. The examples under `examples/*/.agenttales/look/` show how.

## An optional style sheet

Put `look.css` next to the settings. Start with a small rule.

```css
#map .cells { border-radius: 8px }
#map .c.done { box-shadow: 0 2px 3px var(--ink) }
```

Use one selector per rule. Start with `header`, `#map`, `#now`, `#next` or
`#shipped-list` to limit it to that part. Use spaces or a spaced `>` between
names. Add `:first-child`, `:last-child`, `:nth-child(2n+1)`, `:is(.done)`
or `:not(.done)`. Use `@media` for min-width or max-width in pixels or
prefers-color-scheme. Keep to 400 rules.

| End the selector here | What it can set |
|---|---|
| `h1`, `h2`, `h3`, `p`, `small`, `b`, `a`, `#title`, `#about`, `#pick`, `.fig`, `.links` | `color` |
| `.slats i`, `.group`, `.cells`, `.pic`, `.shipped li`, also `h2` with labelled headings | `color`, `background`, `background-color`, `background-image`, `background-size`, `background-position`, `border-color`, `border-radius` up to 12px and `box-shadow` |
| `#map .c` with optional `.done`, `.doing`, `.waiting`, `.todo` or `.planned` | `border-radius` in pixels or percent and `box-shadow` |
| `.banner`, `#shipped-list img`, `#shipped-list video` | `border-radius` up to 12px |

The sheet takes precedence over the usual page colours and decoration.
The amber background on the figure for questions stays in place. The page
also keeps its keyboard focus ring and can adjust paint for contrast.
A border colour only shows where the page draws a border.

Use ordinary CSS colour names, hex, `rgb()`, `rgba()`, `hsl()` or `hsla()`.
You can also use `var(--ink)` and similarly page, link, accent, panel, top,
top-ink, soft, line, label, label-ink, title, on-accent and the five states.

Choose a background independently of the text. AgentTales leaves out
`background: currentColor` and `background-color: currentColor` because
changing the text colour would change its background too.

Use one colour, local picture such as `url(peak.svg)` or linear or radial
gradient for a background. Repeating gradients work too. Use named or
hex stops. Keep position and size separate, with up to two values such
as `center`, `cover`, pixels or percentages. Avoid slashes and nested
functions. Use one outer shadow with whole pixels and the
colour last. The larger offset plus blur and spread may reach 6px on cards
and 10px elsewhere. The page owns layout and movement. A rule it leaves
out gets a line number at the foot. Sheets cannot supply content, fonts,
animations, imports or scripts. Browsers without CSS scope or constructed
style sheets keep the settings alone.

## What keeps a look in its place

See the [reader tests](../test/looks.test.js) and [browser tests](../test/looks-page.test.js).

| Promise | How to try it |
|---|---|
| A look cannot run code or fetch an outside file. | The file and route tests try links, oversized files, active drawings and unlisted names. Only checked bytes are served. Drawings have their own sandbox. Tests try costly dashed curves and chained clips in the top picture and list sample, then check typing and new frames. |
| A sheet cannot select another page or the live line, question, forms or buttons for sending. | The style-sheet test checks rebuilt rules. Each dressed part has a CSS scope and confines layout and painting. The hostile-look test also bypasses the filter and compares the question's styles and pixels, checks the button and sends to a stand-in. |
| Stacked accents stay out of other projects’ questions. | Try U+033F repeated above a Hebrew letter or U+0333 below it, with and without U+200C between marks. The server leaves out repeated, incompatible and excess marks in board text for display. Each question on a project page clips its contents at its own edge, with padding for the keyboard outline. The page clips whole rows on *All boards*, including the questions and *Not shown*, and in *Other boards*. The [ink tests](../test/looks-ink.test.js) compare ordinary writing with clipping lifted and put raw stacks directly in the page to check neighbouring rows. A [keyboard test](../test/looks-page.test.js) checks that the outlines still fit. |
| A sheet cannot move a question or cover a finished picture with padding. | The browser tests check that each listed property changes the computed style in every map shape. They compare boxes before and after paint, including a scrolled board update. The page compares positions and sizes in the same turn, counting from the top of the document, including the question and the first 60 cards. A change over half a pixel or a failed measurement switches off the sheet. The test also bypasses the filter with 1,200px of padding. |
| Paint leaves words and states readable. | Tests measure real pixels in both schemes on demo, quiet and generated pages. The browser can change the ink or put a solid plate behind words. The page checks again after a redraw, a scheme change or a resize. Tests check scores after a refresh and a gallery note as it appears. |
| Keyboard focus stays visible on a painted tile. | Tests measure the ring against the tile on all four sides, in both schemes. |
| The rack screws stay outside the lights. | The rack test compares pixels across the entire row before and after a sheet tries to shift or repeat its screws. |

A picture, different type and wrapping can make the header taller. In our
Chrome test with a 60-letter name, 240-letter description, six long links
and five four-digit scores, the question started up to 849px lower than on
the quiet page. The test allows 900px at 375, 899, 900, 1280 and 2560px
wide. This measures that fixture. Other fonts and devices can differ.

The layout check cannot judge the meaning of a picture or a font. A
picture can contain writing and a font can draw misleading letters.
Project links, descriptions and section headings can still mislead you.
The display name also labels
questions on *All boards*. Two projects can claim the same name. Check
the project address before answering if the name is ambiguous.
A project look loads automatically. Treat it with the same care as its board. Only the real
forms, on AgentTales's own paper, can send. The top picture and normal
wrapping can change where a section starts. Look words never sit directly
over the photograph.

A look cannot add sections, rearrange them, change a state name or hint,
style a question, or run a scene drawn from live card data. Use still art
and gentle decorative motion instead.
