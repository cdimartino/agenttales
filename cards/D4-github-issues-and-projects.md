---
id: D4
title: GitHub Issues and Projects
release: 0.4
size: L
needs: D1
owns: src/boards/github.js, docs/privacy.md, test/boards/github.test.js
state: done
---
# D4 · GitHub Issues and Projects

Many agents work straight from GitHub issues. This is the first board that isn't on the computer, so it changes the privacy promise for whoever turns it on.

## Build

- Off until somebody adds a repository. Use the `gh` command they've already signed in with. Never ask for, keep or show a token.
- Issues, pull requests and Projects columns in the usual shape. Pictures from merged pull requests as evidence. Respect the rate limit, and say when the last look was.
- docs/privacy.md says in plain words what leaves the computer with each board. For all but this one, nothing does.

## Done when

- With no GitHub project added, a test proves that nothing goes to the network
- A public repository shows correctly, read only. Tests use recorded replies
- Being offline, signed out or over the limit each gives a plain message and keeps the last good copy
- Nothing is ever written to GitHub

## Notes

### What changed

Adding a folder under `~/.agenttales/github/OWNER/REPOSITORY` is the owner's consent to read that repository with their own `gh`. A clone, a file committed by somebody else or a folder that merely exists cannot switch it on. The owner can name one Project in `project.txt`. The normal sign-in could read a named public Project without permission to list Projects. See [Privacy](../docs/privacy.md) for setup and removal.

The reader combines related issues and pull requests. It uses Project columns, trusted questions and review requests, and directs the owner to GitHub for any action. It keeps a small copy locally and dates it in the project description. A restart needs two polls to show both the copy and a warning. The collector settles old cards the first time it sees them, so the reader waits for likely pictures or three unsuccessful looks before releasing those cards.

### Checks on 29–30 December 2026

- Node 26.15.0, gh 2.107.0, macOS. All 43 GitHub tests passed here and in a scratch copy of C2 at bdc81e3. The full check passed with 311 tests and 17 skips. For 5,000 cards the best of three reads took 4.6 ms and a stamp under 0.1 ms.
- With only local boards the CLI and eight seconds of server use made no external connection or lookup and started no network command. A GitHub remote and an unadded folder were present. The controls detected both the stand-in gh and a blocked fetch to a test address. Under a macOS outbound network block the demo home, three project pages and their four data endpoints all returned 200.
- Recorded public MrLesk/Backlog.md and github/roadmap Project 4247 replies. Reduced the lists and fields and replaced words, addresses, dates, identifiers and people with Paper Boats examples. Added edge cases by hand. Limit responses follow [GitHub’s limits guide](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api). We did not exhaust a shared allowance.
- Backlog.md returned 62 open issues and 24 open pull requests. Kept the newest 300 of 421 closed issues and 300 of 814 merged requests. The 686 rows yielded 531 cards after grouping and dropping abandoned work. Six pictures arrived. The first 15 queries cost 22 points. An unreachable proxy and a separate empty sign-in folder each gave the right warning, preserved the timestamp and kept 531 cards on restart. Recovery cleared the warning.
- The roadmap returned 231 open issues, 771 closed issues and no pull requests. Of 300 recent closures, 223 were completed. The page had 454 cards, including 92 open issues in Shipped. Checked five issue numbers and titles against the public pages. The Project supplied 229 column values in four columns.
- Over 602 seconds the roadmap made 42 calls, 18 to initialise and four rounds of six. Each later round cost three GraphQL points, about 90 points and 180 requests per hour at two-minute intervals. Of the Project reads, 13 returned 304. Surprisingly, gh exits 1 for those successful unchanged reads. The initial point count was lost because the measuring script expected LF and gh used CRLF.
- Inspected rendered snapshots at 375 and 1280 pixels in light and dark, including a made-up board with pictures and a stale copy. No blocked resources or browser errors in the finished renders.

### What failed first

The shared check reported a missing test file. All 14 initial reader and mapping tests failed on the stub. The request tests lacked a reader, then the two-repository trial made only 12 of 16 calls because its second folder had not been added. A first check in progress returned false empty figures. Project tests lacked a title and a bad-address warning. An old card appeared before its picture, and one refused redirect initially hid later attachments. The privacy test found no file. With the opt-in deliberately enabled early, the local-only trial failed at status. A retry assertion measured from too late under load and now checks the deadline from the start of the request.

Final regression tests caught a missing Project action link, a damaged row hiding a neighbour, malformed pages replacing the good copy and a second repository running after the first reached the limit. The reader now checks replies before replacement and shares the pause across its queue. Every logged request in the reply tests was a fixed GraphQL read or a GET. No answers or changes went to GitHub.

### Follow-up for the other cards

See the [consent decision](../docs/plan.md), [questions for people](../docs/open.md) and [later work](../docs/later.md).

- C3 should cover the folder rule, the three fixed queries and GET, disabled prompts, telemetry and update checks, both picture hosts, and trusted comment authors in SECURITY.md.
- C5 should update README Privacy and link the guide. S3 should qualify the local-only wording in the site FAQ and Local connection. The command help also needs that exception. All three claims apply only until a GitHub folder is added.
- Later, consider accepting a URL directly, showing copy age in text status, discovering Projects, cross-repository Projects, drafts and Enterprise Server. Today `status --json` includes the age in `about`. A custom description replaces it. Renaming a project while offline can leave only the warning until the next good check.
- No person tried setup or the questions. Ask a newcomer to follow the privacy page and explain what leaves the computer, then ask an owner to compare waiting cards with their own board. With a consenting owner, check columns in a private Project and a picture from a private repository. Only public data and stand-ins were tried.

### After the first review

- A later pull request could hide a question or closure that arrived during a check. Each list now keeps its own starting point across pages. Both changes appeared on the next check in the regression tests.
- Three successive limits used to lose a picture for good. All three now pause downloads and the next successful check gets the picture. Filtering full paths before picking six files also kept app assets from crowding out the screenshot.
- A secondary limit can arrive inside a successful HTTP 200 reply. The queue stopped after one request instead of five. With the method check deliberately weakened in a scratch copy, all four tests caught writes to a valid path. With it restored, none started gh.
- Two long descriptions and a comment took 10.35 seconds to format. Limiting the text before cleanup reduced that to 0.2 ms. The reader still searches the full body for attachments.
- The privacy check now takes board names from the installed readers. The CLI and server stayed local with all four local boards, including Task Master. The full check passed with 346 tests passing and 18 skipped. A read of 5,000 cards took 5.2 ms at best.
- Checked the made-up board at 375 and 1280 pixels in light and dark, including offline and rate limit messages. This round used recorded replies and stand-ins. Private Projects, private pictures and setup by a newcomer remain untried.

### After the second review

- Two reports showed no waiting card and one showed a settled question. The reader now looks at complete lines in the last 4,000 characters of a trusted comment. It keeps the last visible question in the details. A stray HTML comment opener no longer swallows it. Questions inside closed comments stay hidden, even when the opener falls outside the excerpt.
- All three cases now show one waiting card with the right question through the stand-in, Watch and the page data. Inspected the same final question after a 90-race report at 375 and 1280 pixels in light and dark. The four renders had no errors or blocked requests.
- Trimming had made the timing test too easy. Putting words either side of 65,000 line breaks took 2,265 ms with the description limit removed and 0.3 ms with it restored in paired runs under load. The full check passed with 349 tests passing and 18 skipped.
- No person tried the long report. This round used made-up comments and no live repository. Private Projects, private pictures and first-time setup still need people.

### After the third review

- A less-than sign could pair with an arrow several lines later and erase a whole question. Two questions disappeared, three changed meaning and a summary lost its placeholder. The reader now recognises tags more narrowly and keeps code between matching backticks. All five questions and a sixth with double backticks came through intact. The summary kept the placeholder and left out a signed picture link.
- The expanded report keeps its paragraphs. The privacy guide now describes the 4,000 characters kept with a question. Disabling the whole-line check made a clipped example appear as a question, and the new test caught it.
- Brought in C2 at c6524fa. The combined check passed with 386 tests passing and 18 skipped. Formatting the long descriptions and comment took 0.2 ms. Inspected the expanded report at 375 and 1280 pixels in light and dark. The comparison and arrow stayed visible in all four renders with no blocked requests or browser errors.
- Used made-up reports and recorded replies. No person tried these changes. Private Projects, private pictures and newcomer setup remain untried.

### After the fourth review

- Removing HTML comments before recognising code lost two questions and emptied a code example in a third. The reader now recognises both together. All three questions reached the page intact. A backtick in a hidden note stayed hidden, and a stray backtick in another paragraph no longer changed the question. Summaries skip multiline image tags and hidden notes that run past the cut.
- Surprisingly, even a marker before the excerpt could hide a final question. Added tests for quoted and stray markers before long reports. Nine trials with about 65,000 characters each kept the final question. The slowest took 4.1 ms here.
- A simulated GraphQL refusal with HTTP 200 first said GitHub was having trouble. It now explains the access problem, keeps the dated copy and clears on recovery. The full check passed with 392 tests passing and 18 skipped.
- Inspected the expanded question at 375 and 1280 pixels in light and dark, including the offline, limited and refused cases. No browser errors or blocked requests. This round used stand-ins and made-up reports. No person tried the wording, private Projects, private pictures or first-time setup.

### Verification

Checked 415462e from a clean clone on 30 December 2026, on macOS with Node 26.15 and gh 2.107, at a load of 16 to 32. Every line of *Done when* holds.

- `tools/check.sh` passed (392 passed, 18 skipped, 0 failed). Merged in a scratch clone with that day's `main` at e1a344b it passed too (411 passed, 18 skipped). Only docs/later.md and docs/open.md clash there, and keeping both sides' lines settles it.
- **Nothing goes out unasked.** The test passes, and fails when an unadded folder is picked up. Separately, the demo ran with outside connections blocked by macOS, showed all three boards and opened no outside socket in 15 seconds. A folder that existed but wasn't added caused no request.
- **Two public repositories, compared card by card with GitHub's own REST lists.** charmbracelet/vhs: 576 cards, with every title, state and closing date right. The seven missing are the oldest of 307 merged pull requests, as the page says. Four cards had pictures. github/roadmap with Project 4247: 454 cards, no open issue missing, and all 229 column values in the right place.
- **Failures through the real program**, on copies of those two boards: unreachable proxy, empty sign-in folder, no gh, a relative path to gh, a gh that hangs, a gh that returns noise, and a made-up reply for a used-up limit. Each gave one plain sentence with the time of the copy, kept all 576 and 454 cards, and cleared on the next good look. A real limit was not exhausted.
- **Nothing is written.** All 140 logged requests were a fixed `query` or a GET. With the method check weakened, all four write tests fail. No token or signed picture address was in any copy or log.
- Five more guards, broken one at a time: four made a test fail (finding unadded folders, keeping the last copy, picture hosts, signed out). The fifth didn't: `enabled()` without its look at the list of added folders passes all 66 tests. That is a second lock behind `find`. In use, `agenttales remove` stopped a repository's requests while the other one carried on.
- A hostile repository (markup, control characters, `__proto__`, `--input` as a page cursor, `../` in picture names, HTML named `.png`): no script ran, no link left GitHub, nothing was saved outside its folder. 1,400 items with 65,000-character descriptions were read in 9.5 s, and the page never waited more than 0.1 s. Three servers and six commands on one home agreed. Thirty kills during reads lost no card and left no damaged file.
- **Known limits.** A `<` straight before a word, followed by a blank line and a question with `>` in it, still loses the question without a word, as review 5 says. A title of 256 letters without a space makes *To come* scroll sideways. That is the page's layout, for any board.
- Not tried: a private Project, pictures from a private repository, and setup by a person.
