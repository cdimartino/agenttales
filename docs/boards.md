# Adding a board

A board translates one tool’s projects and cards into the values AgentTales displays. Add one JavaScript file under `src/boards/` and one test under `test/boards/`. The program discovers the file on startup. There’s no list to update.

## Walk through a board

Use Node 22.15 or later from the repository root. No install or build is needed. These examples use a POSIX shell. Jotter is a made-up tool with a `jotter.txt` in each project folder. Each line holds a permanent id, a state and a title, separated by spaces.

### 1. Start with an empty file

Keep the examples away from your own boards and settings. Use a new scratch directory.

```sh
scratch=$(mktemp -d)
export AGENTTALES_HOME="$scratch/home" KANGENTIC_DATA_DIR="$scratch/kangentic"
touch src/boards/jotter.js
probe() {
  node --input-type=module -e "import {findProjects} from './src/boards/index.js'; console.log((await findProjects({folders:[],projects:{}})).problems[0]?.problem)"
}
probe
```

Expect `src/boards/jotter.js has no default export`. An incomplete file leaves the other readers available.

### 2. Find the projects

Put this in the file. `agenttales add` calls `detects` with an absolute folder. AgentTales remembers the folder and passes it in `config.folders`. Use the same key every time, even if a project changes its display name.

```js
import fs from 'node:fs';
import path from 'node:path';

const file = folder => path.join(folder, 'jotter.txt');
const detects = folder => fs.existsSync(file(folder));

export default {
  id: 'jotter', name: 'Jotter', detects,
  find: config => config.folders.filter(detects).map(folder => ({
    key: 'jotter:' + folder, name: path.basename(folder), path: folder,
  })),
};
```

Run `probe` again. This time it says `src/boards/jotter.js has no stamp()`.

### 3. Notice a change and read the cards

Replace the file with this complete version. A change in size or modification time prompts a fresh read. Jotter knows which cards are in progress but can’t tell whether an agent is working now.

```js
// src/boards/jotter.js
import fs from 'node:fs';
import path from 'node:path';

const file = folder => path.join(folder, 'jotter.txt');
const detects = folder => fs.existsSync(file(folder));

function open(project, read) {
  try { return read(file(project.path)); }
  catch (cause) { throw Error('Check that you can open jotter.txt', { cause }); }
}

export default {
  id: 'jotter', name: 'Jotter', detects,
  find: config => config.folders.filter(detects).map(folder => ({
    key: 'jotter:' + folder, name: path.basename(folder), path: folder,
  })),
  stamp(project) {
    const stat = open(project, fs.statSync);
    return stat.mtimeMs + '-' + stat.size;
  },
  read(project) {
    const lines = open(project, f => fs.readFileSync(f, 'utf8')).split(/\r?\n/);
    const cards = [], ids = new Set();
    for (const [i, line] of lines.entries()) {
      if (!line.trim()) continue;
      const [id, state, ...rest] = line.trim().split(/\s+/);
      const title = rest.join(' ');
      if (!title || ids.has(id) || !['todo', 'doing', 'done'].includes(state))
        throw Error(`Check line ${i + 1} of jotter.txt for a unique id, state and title`);
      ids.add(id);
      cards.push({
        id, title, state, step: state === 'doing' ? 'Building' : '',
        working: false, waiting: null, group: '', summary: '', links: [],
        evidence: { files: [] },
      });
    }
    return { steps: ['Building'], cards, ideas: 0 };
  },
};
```

Run `probe` again. It prints `undefined` when there’s no problem to report. That checks discovery. To check the reader, run `node --test --test-name-pattern="every board runs" test/boards/all.test.js`. Expect this message.

> src/boards/jotter.js has no tests. Make test/boards/jotter.test.js as docs/boards.md shows.

### 4. Make the examples that every reader must handle

The shared tests supply a new temporary folder for each case. Your five functions make the tool’s files there. They may be async. Only the test writes these files.

```js
// test/boards/jotter.test.js
import fs from 'node:fs';
import path from 'node:path';
import board from '../../src/boards/jotter.js';
import { shared } from './shared.js';

const file = dir => path.join(dir, 'jotter.txt');
const write = (dir, text) => fs.writeFileSync(file(dir), text);
shared(board, {
  empty: dir => write(dir, ''),
  usual: dir => write(dir, '1 todo Sail\n2 doing Hull\n3 done Rain\n'),
  change: dir => write(dir, '1 todo Sail\n2 done Painted hull\n3 done Rain\n'),
  huge: (dir, count) => write(dir, Array.from({ length: count }, (_, i) => i + ' todo Sail').join('\n')),
  broken: dir => write(dir, '1 unfinished'),
});
```

Run `node --test --test-reporter=spec test/boards/jotter.test.js`. Look for `Jotter: 5,000 cards` and ten passing tests. For your own tool, replace both occurrences of `jotter` in the paths and use its format throughout.

- `empty` must still produce a discoverable project. `usual` includes done, doing and todo cards, plus a waiting card if the tool knows about questions.
- `change` edits the usual project. Make a change the stamp can detect even on a filesystem with a coarse clock. `broken` damages the usual project enough to make reading impossible. The suite separately removes the entire project.
- `huge` creates exactly the requested number of cards. Close any database handles before returning. Keep files out of `dir/home`, reserved for AgentTales.
- The optional sixth function `config: dir => ({ folders: [dir], projects: {} })` shows the default. Override it for a different layout. Add ordinary Node tests to the same file for things only your tool knows.

Before you share a board, add a section with its name to [privacy.md](privacy.md). Say what it sends and to whom, even if that’s nothing. `tools/check.sh` fails without it.

### 5. See a mistake

In `cards.push`, change `id, title, state,` to `id, title, state: state === 'done' ? 'finished' : state,`. Repeat the test command. Look for this line.

> Card 3 (“Rain”): state is “finished”. Use done, doing, todo or planned.

Undo that change. Run the test again to see it pass.

### 6. Try a project

Run the local copy of `agenttales add` and `agenttales status` in the same shell as step 1.

```sh
mkdir "$scratch/boats"
printf '1 todo Sail\n2 doing Hull\n3 done Rain\n' > "$scratch/boats/jotter.txt"
node bin/agenttales.js add "$scratch/boats"
node bin/agenttales.js status
```

Expect these two lines.

```text
Watching boats (Jotter).
boats: 1 of 3 done, 1 paused
```

Use `status --json` to check counts and problems in a script. Close the scratch shell when finished.

## Reference

| Part | What to return |
|---|---|
| Default export | An object with a unique `id` matching the filename without `.js` (lowercase letters and digits) and a display `name`. Optional numeric `order` defaults to 50. Lower numbers come first, then id. This decides which project gets a short address when names coincide. |
| `look(config)` | Optional list of absolute paths searched automatically. |
| `start` | Optional sentence on how to get started. Use `{add}` for the local command. |
| `detects(folder)` | A boolean, immediately. Omit for a tool that finds all projects by itself. |
| `find(config)` | An array of projects or a promise for one. Return `[]` if there are none. Each project has a unique stable `key` beginning with the board id and a colon, a nonempty `name`, and `path` (absolute folder or `null`). Optional `about` and `links` are displayed. For detected folders, return the added folder itself as `path`. Set `away` to a short reason if a known project cannot be opened. Extra fields are available to your reader. |
| `stamp(project)` | A string, immediately. Same until something visible changes. Checked every three seconds. Include renames, deletions and changes to settings that affect the cards. |
| `read(project)` | An object, immediately. `steps` lists the in-progress column names in display order, `cards` lists all cards, `ideas` counts unplanned ideas (zero if unknown). |

| Card field | Value |
|---|---|
| `id`, `title` | Unique string id and nonempty title. Only planned work can have an empty id. |
| `state` | `todo` before work starts, `doing` for work in progress, `done` when finished, `planned` for agreed work without a card yet. |
| `step`, `group`, `summary` | Strings. Use `''` when absent. A doing card’s step must be in `steps` unless waiting. Group by plan or milestone. |
| `working` | Boolean. Use true only for an agent working right now. |
| `waiting` | `null` or `{ text, detail?, since?, links?, choices?, act? }`. Use the short question for text and full words for detail. Never mark working, done or planned cards as waiting. Choices are an array of `{ text, recommended }` with a boolean recommendation. For a board action give directions in `act` and omit choices. |
| `startedAt`, `finishedAt`, `waiting.since` | Optional ISO dates. Multiply Unix seconds by 1000 before calling `new Date(ms).toISOString()`. |
| `links` | An array of `{ label, url }` with HTTP or HTTPS URLs. Use `[]` if unknown. |
| `evidence` | `{ files: [] }` or a list in `files` of `{ file, name?, title? }` with absolute file paths. Optional `commits: { from, to }` gives the range to look in for pictures. |

## Rules

- Use `readText` from `src/read.js` for project text files. Give settings a 1 MB limit. It checks the size and file type before reading.
- Open files and databases read only. Keep them unlocked. Don’t change a project, run its scripts, or start an agent.
- If the project name comes from a damaged file, let `find` use the folder name and let `read` explain the damage. Throwing from `find` hides all that tool’s projects.
- To skip a row, filter it out before mapping rows to cards. Returning nothing inside `map` leaves a missing card. AgentTales reports the problem on that project and keeps its last good copy.
- Show what the tool knows. Preserve a usable card with a missing title by using its id as the title. Keep a card on an unknown active step by including that step in `steps` after the known ones.
- An unreadable project must throw an `Error` so the page can keep the last good copy. Say what went wrong and what to do in one line of 10 to 200 characters. Leave out paths, technical errors and the final full stop. The tests reject common runtime wording even inside a longer sentence, including “Cannot read”, “Unexpected end”, “Unexpected token”, “undefined” and “not a database”. Try “Check that you can open the board file” for a missing file.
- For 5,000 cards keep `read` under three seconds and `stamp` under 300 milliseconds, best of three.
- Use made-up projects in tests. Never send anything to a real board.

## When the tool is slow

AgentTales asks `find` about every 30 seconds and gives it ten seconds. The optional second argument is the tool's previous list of projects, if available. Use asynchronous work there for the first copy, with your own timeout. Keep known projects in the list even if the tool is away. If `find` fails, the running page keeps its previous list and shows the problem.

Later, let `stamp` start a background refresh if one is due and none is running. Return the current stamp immediately. Store the new copy or problem when the refresh finishes, then change the stamp. Have `read` return the last copy or throw the last problem. Neither method can return a promise.

## Taking answers

Leave all four parts out for a read-only tool. Otherwise supply them together.

| Part | Meaning |
|---|---|
| `canAnswer: true` | The tool takes answers and feedback. |
| `goes: { card, feedback }` | Two short sentences explaining where each kind of message goes and whether an agent starts. |
| `async answer(project, card, text, ref)` | Send through the tool’s own command or local server. A null card means feedback. Include the unique reference. Return `{ state, say }` with a plain explanation. Use `sent` only for confirmed delivery, `held` for a message kept for later, `unsure` when it might have arrived, or `failed` for a refusal. |
| `arrived(project, card, ref)` | Check synchronously for the reference. Return a receipt as above or `null` if absent. Throw if the lookup failed. Existing readers may also return `delivered`, `queued`, `held` or `lost`. |

Never use a shell. Pass the words as a single argument to a trusted command outside the project. Stay off the network. Never write board files yourself. Test the sender with a stand-in, including refusals, timeouts and duplicate presses.

## Without writing code

Put an `agenttales.json` in the project's folder and run `agenttales add` there. See [Ridgeline](../examples/ridgeline/agenttales.json) for results and choices and [Stockwell](../examples/stockwell/agenttales.json) for a sign-off. The demo converts days ago to dates. Use ISO dates in your own file. `pictures` must be inside the folder.

```json
{
  "name": "Ridgeline",
  "about": "One sentence for the owner.",
  "steps": ["Planning", "Building", "Testing"],
  "cards": [
    { "id": "1", "title": "Maps with no signal", "state": "done", "finishedAt": "2026-12-20T10:00:00Z", "summary": "Pick an area to download before a walk.",
      "pictures": [{ "file": "pictures/maps-with-no-signal.png", "title": "Choosing an area to download" }] },
    { "id": "11", "title": "Share where I am", "state": "doing", "step": "Planning", "waiting": { "text": "Should sharing stop by itself after a while?" } }
  ]
}
```
