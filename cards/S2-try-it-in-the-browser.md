---
id: S2
title: Try it in the browser
release: 0.3
size: M
needs: S1, F1, B1, B2, B6, F3
owns: site/demo/, tools/build-demo.js, site/_tools/demo.test.js, site/_tools/site.test.js, site/index.html, site/features.html, AGENTS.md, CONTRIBUTING.md, docs/plan.md, docs/open.md
state: done
---
# S2 · Try it in the browser

The best argument is using it. The demo's projects can run on the site with no install.

## Build

- `tools/build-demo.js` makes a static copy of the real page with the demo's projects in it. The same page code as the app, not a second version.
- It's plainly marked as made up. Sending an answer shows what would happen and says that nothing was sent.
- Work moves on by itself while somebody watches, so that they see it live.

## Done when

- It works from any folder on a plain file server, on a phone's width too
- A change to the page shows up in the demo by running one command, and a test fails if the two drift apart
- It makes no request to anywhere else

## Notes

The browser demo uses the app’s own page files and 18 snapshots of its local server across eight moments. Run `node tools/build-demo.js` and commit `site/demo/` when the comparison test asks. It catches both changed bytes and extra files. The skill suggestion is omitted because it names a folder on the builder’s computer.

Carry over the one-line **Browser demo** link to `demo/` in `site/index.html`, inside `#try` just below “Three made-up projects to explore”. That link is the only front-page edit. The read-only instructions there refer to the terminal demo. The feature directory links directly to the browser demo too.

The page calls its source “a made-up board” because the example file reader itself cannot accept answers. Messages stay in the browser. Eight seconds after an answer, the next poll shows the boat card back in Building. A message leaves sign-off waiting. The story stops so finished work stays finished. **Start again** resets the story and its drafts.

Chrome showed the first new tile after 16 seconds without a reload, with the Paper Boats count up from 12 to 13. Checked all four pages at 375 and 1280 pixels in light and dark, on a bare server under a nested path and on Python’s file server. No errors, sideways scroll or outside requests. Initial loads were 237 KB for the list and 261–461 KB for a project, films included. All 15 original media files matched the examples byte for byte.

Two surprises were the temporary board key appearing in media addresses and the press identifier being unavailable on some plain HTTP pages. The builder uses stable keys and the demo supplies its own identifier when needed. A linked question also needed room above it for the sticky notice.

No newcomer tried the wording or pacing. A real phone, Safari, Firefox and Windows remain untried. Safari may need a server that supports byte ranges for films. See [open questions](../docs/open.md).

### Verification

- In a clean clone of `830a1a0`, `tools/check.sh` passed: 584 tests, 561 passed and 23 skipped. No demo test was among the skips.
- Only `site/demo/` was served, by Python’s file server, from `a folder & ünï/v1.2/try/`. The list and Paper Boats were looked at at 1280 pixels, the list’s questions, Paper Boats and the Shed at 375, and Paper Boats at 320 too. Nothing scrolled sideways, the console stayed empty and no request failed or left the folder. The front page’s link opened the demo.
- Left alone after Start again, Paper Boats went from 12 finished to 13 after 16 seconds and 14 after 48, and asked about the ice after 56, without a reload. An answered card went back to Building.
- A double press made one receipt. HTML, right-to-left marks and 3,000 letters without a space, 40 messages to one card, an empty answer and a card that isn’t waiting did no harm. The made-up pull request link stayed on the page and said so.
- An unchanged rebuild changed no byte, and neither did two at once. An edit to `web/next/next.js` failed the comparison test, which named the file and the command. After that command the test passed.
- With HTML in the titles and 3,000 more cards, the built page ran none of it and refreshed in 75 ms. A title that starts like a picture’s address, `/shipped/x/y.png`, stopped the build with a 404 and wrote nothing.
- All 22 pictures and frames from both films were looked at. The Shed’s film played on the page. The 15 originals are the same files as in `examples/`. The sounds were not listened to.
- Not mended: a build that is killed can leave a `site/demo-build-…` folder, which Git shows as new. The demo itself was whole after each of 11 kills. Delete the folder before committing.
- Not mended: if a later version tells a shorter story, a tab left open from before says “Updating has stopped. AgentTales isn’t running.” Start again clears it.
