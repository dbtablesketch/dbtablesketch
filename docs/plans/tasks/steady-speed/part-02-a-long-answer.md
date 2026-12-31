# Part 2: A long answer keeps less

## Goal

A text of 128,000 tokens is drawn without a task over 50 ms in every sample, since the page keeps and throws away less while it grows.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/archive/assistant-panel/README.md`, only the lines with AI-03.4, D45, D49 and D50 (`grep -n`).
3. The files the Code section names.

## Known facts

- `answer-text.svelte` draws at most 500 new characters in a frame and reads only the last section again, at most 20 times a second. Sections are about 2,000 to 6,000 characters, so a text of this size has many of them, and all of their elements stay in the page, skipped out of view (`skipped-out-of-view.ts`): the browser skips their layout, but the collector still walks through them.
- `AnswerSection.nodes` keeps the parsed nodes of each finished section for good.
- `textToDrawNext`, `text.startsWith` and `AnswerSectionReader.read` look at the whole text each time; `seenText` is there since each look makes one text of all the pieces.
- The cause that part 1 found goes before every guess here.

## Code

Files: `apps/web/src/lib/features/assistant/answer-text.svelte`, `answer-sections.ts`, `skipped-out-of-view.ts`, their tests, `apps/web/src/lib/features/discussions/message-text/`.

Begin with part 1's table, then measure before changing: how many elements, listeners and `WeakMap` entries a finished text holds, and which of them come from one section. In this order, each only when the numbers ask for it:

1. **Fewer things for each element**: what a drawn node of `message-text.svelte` makes in effects, attachments and snippets that a finished section never needs again.
2. **Parsed nodes only as long as they are drawn or grow.**
3. **Sections far out of view not in the page**: a finished section more than a few screens away gives its elements back and keeps its measured height, and is drawn again before it comes into view. Find in page, selecting and copying all of an answer, the kept scroll place and what a screen reader reads must still work: `assistant-long-answers.spec.ts` gets a test for each that it does not have. If one of them cannot be kept, do not do this and say so.

## Steps

1. `git pull` on `feat/steady-speed`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-03.4 passes in all 24 repeats of the sampling job, and Handoff has its longest task in each.
- Find in page, copying and reading an answer do what they did, each with a test.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
