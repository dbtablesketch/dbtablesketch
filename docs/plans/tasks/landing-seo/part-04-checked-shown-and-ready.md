# Part 4: Checked, shown and ready

## Goal

The page is right at every width and in both themes, and the owner can look at it before it is merged.

## Read first

1. This plan's README and part 3's Handoff.
2. `~/prefetch/dbtablesketch/landing-page/sections.ts` and `fit-check.ts`: pictures of the sections and a search for cut-off content.
3. The files the Code section names.

## Known facts

- Look at 320, 390, 768, 1024, 1256 and 1440 by eye, light and dark. One Chrome at a time, or the laptop stalls.
- The HTML of the page is 755 kB, 291 kB of it what React reads again; over the net it is far smaller. Lighthouse holds the page to 90 in four categories (WS-10.3).
- The preview picture of links is `website/public/social-preview.png` with the words of the h1, which stays.
For the owner's look the adviser wants, beside the other pictures, in `~/prefetch/dbtablesketch/landing-seo/pictures/for-the-owner/`: `page-light.png` and `page-dark.png` (the whole page at 1256), `questions.png` (one open), `support.png` (the last section with a made-up address) and `phone.png` (hero and three sections at 390). Nothing else goes in there.

## Code

- `cd website && bun run dev` (port 5190) for the pictures; into `~/prefetch/dbtablesketch/landing-seo/pictures/`, one of each changed section at 390 and 1256, light, and the whole page at 1256 in both themes. Stop the server and Chrome that you started.
- Mend what is cut off, wraps badly or leaves a hole; a heading has two lines at most at 390.
- Read Lighthouse's scores in the job's log and write them into Handoff, with those of the newest run on `develop`.
- Write into Handoff, for the owner: the headings before and after, the questions, and what would help next outside of this page (pages of their own for SQL to ER diagram and for each database, the sitemap in Search Console).

## Steps

1. `git pull` on `feat/landing-seo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every width was looked at in both themes
- The pull request is ready, with the pictures' folder named in Handoff
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
