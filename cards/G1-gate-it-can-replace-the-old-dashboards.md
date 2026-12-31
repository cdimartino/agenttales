---
id: G1
title: Gate: it can replace the old dashboards
release: 0.2
size: M
needs: F2, B1, B2, B3, B4, B5, B6, B7
owns: docs/gates/0.2.md
state: done
---
# G1 · Gate: it can replace the old dashboards

The owner has his own dashboards on this computer. Version 0.2 should make them unnecessary.

## Build

- Run AgentTales read only against the real boards, with its home folder in scratch. Compare it with the old pages, project by project: finished, under way, waiting, what was shipped.
- Check that *All boards* names every project the old pages do. An older list missed one file board and one Kangentic board. Check both.
- List what the old pages show that AgentTales doesn't. Mend small things here. Pull request approval and card moves are left out on purpose.
- Every page should look like its project, as the old ones do. With the skill from B7, make a look for each of the owner's projects, and put them in `~/.agenttales/looks/`. He asked for this. Add only new folders there, and copy nothing of his into this repository. His old pages are the best guide to what he likes.
- Write the steps for switching over, and for going back. Don't stop or change the old pages.

## Passes when

- Every count agrees with the old pages, or the difference is explained
- Each of the owner's projects with cards has a look of its own that passes `agenttales look check`, seen in light and dark, wide and narrow
- No loss is left that isn't on purpose or in `docs/later.md`
- `docs/open.md` asks the owner to send one real answer and to use it for a week. Neither is claimed to have happened
- The findings in docs/gates name no private work. Details stay in the card's attachments

## Notes

[Gate findings and switch back](../docs/gates/0.2.md) · 30 December 2026

- Compared stable readings for all 16 old listings and found one more board. The old pages counted 731 pieces and the new page counted 762. The extra board, narrower workflow selection and four repeated draft references explain the difference.
- Found seven missed waits. Added plan markers, waiting labels, host-labelled links and a single count for to-do requests. A stand-in kept the message when a start was refused. One guided request and two page-only requests still depend on the old pages.
- All 479 finished IDs and descriptions agreed after 207 hand selections were imported into scratch. Five pictures were SVGs. One service turns out to write the file we read, so keep it running.
- Installed 16 new private looks after all four views passed for each. A fresh agent matched every pair of unlabelled headers. A long list of requests exposed a timeout when capturing deferred pictures. A 30-request fixture now covers it.
- Only the looks were installed. No person tried the changeover, a real reply, a week of use or the return steps. Those checks remain open. The private comparison, loss list, file hashes and commands are on the card.

### Verification · 30 December 2026

Verified from a clean clone of `8dabc83`. [Verdict line by line](../docs/gates/0.2.md#verdict).

- `tools/check.sh` passed with 601 tests, 23 skipped and no failures. The skipped ones need the menu bar build, other tools or a login trial. Against the old code, five of the new tests fail as they should.
- My own comparison gave the same counts before and after a scratch import of 207 entries. All 479 finished descriptions agree in words. Two projects differ in media, as the gate says.
- All 16 looks passed again and I opened every view. The installed files match the list on the card.
- Odd labels, descriptions, plan markers and hostile links stayed inert and fitted at 375 and 1280 pixels. A made-up board of 5,007 cards with 502 waiting was read in 172 ms, opened in 248 ms and its figures added up.
- Two imports at once, and three killed at different moments and run again, ended with the same 207 entries. One needed a third run after about a minute because of a leftover lock.
- The real home had the same files and contents before and after. All old services kept their process IDs. Nothing was sent.
- Four small findings are in the gate file. None blocks the week.
