---
name: advent-day
description: >-
  Put a day of Advent of Building on the site from its YouTube Short and X post: a new day, posts for a day already
  up with a still, or a project reveal. Use when adding Day N to the calendar or page.
---

# Advent day

Each day ships as a **pair**: one YouTube Short and one X post. Both links are required; a day goes on the page only
once both are live. All of a day lives in one entry of `ADVENT_DAYS` in `src/data/advent-of-building.ts`; the page,
day bar, stack of days to come and structured data all follow from it. The newest entry becomes today's wrapped
present when the [production deployment](../../../docs/deployment.md) goes live.

## Steps

1. **Gather the pair.** Get from the owner the day number, the Short's link and the post's link. Stop and ask for
   whichever is missing. Write them the way the existing entries do: `https://youtube.com/shorts/<11-char id>` and
   `https://x.com/<handle>/status/<id>`, with any query string such as `?s=20` removed. Done when both links are in
   that form.
2. **Read the sources.**
   - The Short's title: `curl -s "https://www.youtube.com/oembed?url=<short link>&format=json"`.
   - The post's text, **verbatim**, line breaks included (`\n\n` between paragraphs). X serves no text to scripts,
     so ask the owner to paste the post, and copy it exactly as pasted.
   - Whether the post opens a thread. Most do; confirm with the owner.

   Done when you hold the title, the exact text and the thread answer.

3. **Draft the entry** and show it to the owner before writing it:
   - `title`: short enough to sit on one line beside the video on desktop, about 38 characters at most. Build it
     from the Short's title and the post's opening line, as Days 1 and 2 do.
   - `summary`: one plain sentence on what the video shows.
   - `spoiler`: the same stand-in text as the other days of the same project (read them in the data); a new
     project gets a new playful one.
   - `project`: only once the owner has revealed it (see Reveal below).
   - `videos`: the Short, then the post with `text` and `thread: true` when it opens a thread.

   Done when the owner approves the title and summary.

4. **Write it.** Add the entry in day order. For a day already up with a `still` and no posts (as Day 3 went up),
   add both posts, remove the `still`, and delete its image from `public/images/advent/`: the posts replace it.
   Done when the entry matches the approved draft and `git grep` finds no reference to the deleted image.
5. **Cards.** Make the day's link preview card and remake the series card with the devlog-video skill's
   `site_card.py` (in the vesperframe repo, `.agents/skills/devlog-video/scripts/`), from each day's Shorts
   thumbnail in `~/Movies/Advent of Building/Day NN - Artwork/`:
   - `site_card.py day N "<title>" <Day N Shorts thumbnail> public/images/advent/cards/day-N.png`, with the
     approved `title`;
   - `site_card.py series <Day 1 thumbnail> … <Day N thumbnail> public/images/advent/cards/series.png`.

   Look at both, and at every thumbnail in them, for an unrevealed project name. Done when the day's card and the
   new series card are in `public/images/advent/cards/` and name nothing unrevealed.

6. **Check.** Run `bun run verify`. The data test fails any day without
   exactly one Short and one post with its text, or without its card. Then scan the whole diff for the **unrevealed** project names (kept
   in memory as `advent-unrevealed-names`, never in the repo; ask the owner if you don't have them):
   `git grep -niE "<name>|<name>"` must print nothing, and neither may the commit message. Done when local
   verification passes and the diff and commit message keep the names private.
7. **Look.** With `bun run dev`, open `/advent-of-building/day-N` at about 1440 px wide and at phone width. The title
   sits on one line on desktop; the gift opens; the Short plays; the post's text and thread line show beside it.
   Done when each of those holds at both widths.
8. **Commit** on the working branch as `copy(advent): add Day N, <title>` (or `copy(advent): add Day N's posts` for
   a day that had a still). If the owner asks you to push, use the working branch and open a PR. Use the local
   verification results in the PR because PR activity does not run CI.

## Reveal

When the owner reveals a project, set `project` to its name on every day that shares its `spoiler`, and remove the
name from the `advent-unrevealed-names` memory. Commit it as `copy(advent): reveal <name>`.

## Before this skill

The videos and their post copy come from the `devlog-video` skill's delivery step; this skill starts once the pair is
posted.
