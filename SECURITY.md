# Security

AgentTales reads private work. An answer can reach an agent that changes code. **Anyone who can connect to this computer’s loopback port can open the page and answer.** Use `--read-only` to turn off sending. Stop the server on a shared computer if others must not see your work.

Agents wrote and ran these checks on made-up boards. Nobody outside the project has reviewed them yet. See [what was tried](docs/attacks.md) and [the limits](#limits).

## Report a problem privately

Once the repository is public and reporting is enabled, use the [private report form][report] or choose *Report a vulnerability* in the repository’s security section. [GitHub’s instructions](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately) explain who can use the form.

If the button is missing, open an issue saying only that you have a security report and need a private contact. Keep details, project names, keys and screenshots out of public issues. Use a made-up board to show what happened.

## Who can open the page

| Promise | Test |
|---|---|
| The server binds to `127.0.0.1` only. | [only this computer can connect](test/security.test.js) |
| Requests must name localhost or 127.0.0.1 with the listening port. | [a website that points its own name here is refused](test/security.test.js) |
| Replies tell browsers to keep resources on this origin and refuse framing. They give no other website permission to read them. | [other websites can neither load nor read anything](test/security.test.js) |
| In Chrome another website cannot embed a project, read its data or submit an answer. | [Chrome: another website gets no picture, script, words, frame or answer](test/security.test.js) |
| The Mac menu accepts local HTTP addresses only. | [the menu accepts only a local HTTP page](menubar/app.test.js) |

## Answers

| Promise | Test |
|---|---|
| Each answer needs this page’s origin, JSON content type and the current server’s key. | [an answer needs the origin, the content type and this run's key, each on its own](test/security.test.js) |
| `--read-only` refuses answers even with the key. | [read-only refuses even a valid press](test/security.test.js) |
| A reply to a card needs a question that is still waiting. | [only a card that is waiting can receive an answer](test/security.test.js) |
| Repeating the same press sends once. | [twenty-five presses at once send one answer](test/security.test.js) |
| The server rejects objects and arrays in place of answer text or identifiers. | [a forged card, project or type of value sends nothing](test/security.test.js) |
| Before sending, AgentTales checks for a local HTTP connection and a server that calls itself Kangentic. | [answers go only to Kangentic itself](test/app.test.js), [when nothing is paused the answer is left for the next agent, and a closed Kangentic is said so](test/app.test.js) |

## Files

| Promise | Test |
|---|---|
| Reading the six example boards leaves their project files unchanged. | [every kind of board is left exactly as it was](test/security.test.js) |
| The file board refuses pipes, devices and files larger than 20 MB. | [a pipe, a device or a huge file cannot hold up the other boards](test/security.test.js) |
| The file board skips pictures and notes whose paths lead outside the project. | [pictures and words behind a link out of the project stay out](test/security.test.js) |
| When retrying an empty result, the collector checks the real locations of newly arrived pictures and notes. | [a cached board picks up a late picture but skips a late link outside](test/security.test.js) |
| On this Mac, new answer and picture folders and their files are private to the account. | [copies and answers are readable only by their owner](test/security.test.js) |
| The page refuses unlisted files and malformed media addresses. | [addresses that climb, hide or break are not found](test/security.test.js) |
| Before streaming a file, the server checks the size and change time on the open file. | [a finished film swapped for another file is not served](test/security.test.js) |
| A cancelled download releases the file. | [dropped downloads, long bodies and two thousand requests leave the page answering](test/security.test.js) |
| Import rejects symbolic links in the tested paths. | [refuses linked pictures, enclosing directories, project folders and JSON](test/import.test.js) |
| Import checks the opening bytes against the media type. | [checks signatures as well as the supported extensions and file kind](test/import.test.js) |
| Login setup and removal leave unrelated files alone. | [strangers, including links to marked files, survive on and off](test/login.test.js) |

## Programs

| Promise | Test |
|---|---|
| Git reads override project settings for file watchers, hooks and signature checks. | [nothing named in a project's Git settings runs](test/security.test.js) |
| Git discovery refuses an implicit bare repository on the tested Git version. | [a repository hidden in a folder runs nothing](test/security.test.js) |
| On this Mac, AgentTales checks Git settings where Backlog.md and Beads use commands that could run a project’s filters or hooks, including in other worktrees and submodules. | [the check follows Git into worktrees, submodules and other repositories](test/boards/backlog.test.js), [bd finds only the checked Git](test/boards/beads.test.js) |
| Only a short list of Git commands is allowed. The test tries settings from the installed Git’s own list, a multiline filter value and filter and hook names with invalid UTF-8. | [a board command's Git runs no program, whatever setting names it](test/security.test.js) |
| Backlog.md replies skip Git hooks, automatic maintenance and garbage collection. Standard Git LFS filters are allowed. Extension commands in project settings or included files stop a reply. | [an answer skips the project's hooks and refuses its programs](test/boards/backlog.test.js) |
| When a Git check stops a commit after Backlog.md saved the reply, the receipt says so. | [a reply that was saved but not committed says so](test/boards/backlog.test.js) |
| On Windows, AgentTales removes directories containing Git from the command search path it gives Backlog.md. | [on Windows a board command finds no Git](test/boards/backlog.test.js) |
| AgentTales refuses a reply when it finds two possible backlog folders. | [Backlog.md refuses a reply when two folders could receive it](test/boards/backlog.test.js) |
| Backlog.md gets the words as one argument after the option boundary for a task answer. | [the exact words go after -- with a reference, in this project and offline](test/boards/backlog.test.js) |
| Beads reads request read-only mode with hooks and automatic exports off. | [bd is isolated from the project and inherited settings, custom states and large bare lists work](test/boards/beads.test.js) |
| The Beads reader refuses remote, redirected and ambiguous database settings. | [remote, redirected, ambiguous and proxied projects never run bd](test/boards/beads.test.js), [invalid rows and malformed metadata cannot expose raw errors or select another backend](test/boards/beads.test.js) |

## Words and pictures

| Promise | Test |
|---|---|
| In Chrome the tested markup stays text on the list, project and opened piece. | [Chrome: hostile words in every field stay words on every page](test/security.test.js) |
| A broken character in a card ID leaves other projects’ questions visible in Chrome. | [Chrome: one hostile board cannot hide another's question](test/security.test.js) |
| Malformed descriptions and links cannot replace the other boards’ data in the tested replies. | [one hostile board cannot hide or break the others](test/security.test.js) |
| Long runs of spaces, line breaks and repeated action words pass the one-second check. | [long runs of spaces and words cannot stall the page](test/security.test.js) |
| Display text drops direction overrides. Choices containing them get no buttons. | [words cannot be shown in reverse](test/security.test.js) |
| The command line strips terminal controls and escapes them in status JSON. | [hostile names cannot control the terminal](test/security.test.js) |
| The collector rejects pictures over 100 megapixels when it can read their dimensions. | [a picture with impossible dimensions is not kept](test/security.test.js) |
| Chrome treats a page saved as a PNG as an image. | [Chrome: a picture that is really a page is never run](test/security.test.js) |

## Project looks

| Promise | Test |
|---|---|
| Look files must pass size, file type and drawing checks. | [only bounded plain files, static pictures and simple drawings are read](test/looks.test.js) |
| The tested looks leave the question and its buttons unchanged. | [broken, huge and hostile looks leave the same question pixels and send exactly once](test/looks.test.js) |
| The tested paint rules leave the measured boxes in place. | [every permitted paint leaves every box still, including a scrolled redraw](test/looks-page.test.js) |
| In Chrome the tested tall letters stay out of neighbouring questions. | [a question's letters stay in its own box](test/looks-ink.test.js) |
| `look share` copies the selected look files and leaves a different look in place. | [share publishes only used files, never overwrites, and refuses links along the way](test/look-command.test.js) |

## What goes online

| Promise | Test |
|---|---|
| The GitHub reader needs an added folder under `~/.agenttales/github/OWNER/REPOSITORY`. | [only an explicitly added folder two levels below github is a repository](test/boards/github.test.js) |
| GitHub requests use the three built-in queries or read-only GET routes. | [the request boundary refuses options and unrecognised documents before launch](test/boards/github.test.js) |
| AgentTales asks `gh` to skip prompts, usage reports and update notices. | [recorded public replies produce eight cards, rate-aware refreshes and a daily replacement](test/boards/github.test.js) |
| GitHub pictures come from the two image hosts listed in the [privacy guide](docs/privacy.md). | [skip badges, arbitrary origins, credentials, redirects, oversized data and false types](test/boards/github.test.js) |
| Only comments from owners, members, collaborators and bots can supply a GitHub question. | [only trusted questions, owner columns, requested reviews and eligible merges ask for action on GitHub](test/boards/github.test.js) |

## Limits

- There is no sign-in. Other accounts and containers that can reach the port share that access. The answer key helps against websites. A local program can read it. A service previously using the same address may have left data or code in your browser.
- On Windows, Backlog.md replies in Git projects are refused. Beads gets the Git safety settings without the per-command check. Only the Windows search path rule was tested here.
- Trust your own account’s Git settings, your installed Git, Backlog.md, Beads, GitHub CLI and command search path. Use a current Git. Older versions may ignore safety settings. Backlog.md can write and commit an answer. Its allowed Git LFS settings use the installed `git-lfs`. A local program can claim to be Kangentic. The name check does not authenticate it.
- Programs running as you can change files while they are being read. File sizes and timestamps cannot prove a file is genuine. Shared board files can be links. Existing copies and permissions are left in place. Look check pictures, briefs and saved answers may contain private work.
- Words, links, artwork and fonts can mislead you. A new look may still find a way to hide something. Check the original board when in doubt. An agent may mistake hostile words in a board or a look request for instructions.
- These checks cover particular inputs, browsers and loads. They cannot rule out every resource limit, decoding bug or file race. See [the open questions](docs/open.md).

[report]: https://github.com/cdimartino/agenttales/security/advisories/new
