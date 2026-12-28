# Part 1: What a message shows

## Goal

A message's text becomes a tree of known nodes and that becomes elements, whatever somebody typed.

## Read first

1. This plan's README.
2. D27 in `docs/plans/04-decisions.md`, Text.
3. DS-10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `mdast-util-from-markdown` 2.1.0 is a development dependency of `apps/web`; it becomes a dependency.
- Headings, tables, HTML, images, definitions and thematic breaks show as typed. Switching a construct off is not enough for an image: `![a](https://x)` without images is `!` and a link. Take such a node's characters from the source by its `position`.
- A line break in a paragraph is a break to the reader, though CommonMark makes it a space.
- 10,000 characters `>` are thousands of nested quotes: neither the walk nor the component may recurse that deep. Draw what is below a fixed depth as the characters typed.
- An address is judged after the parser has read its entities, by `new URL(...)`'s `protocol` and never by a pattern on the text: a browser drops tabs and line breaks in it.

## Code

Files: `apps/web/src/lib/features/discussions/message-text/` (new: `message-nodes.ts`, `read-message.ts`, `safe-address.ts`, `message-text.svelte`, `message-inline.svelte`, `plain-beginning.ts`), their Vitest files, `apps/web/package.json`, `docs/plans/04-decisions.md` (what D27 left open about bare addresses).

1. **`message-nodes.ts`**: this app's own node types: paragraph, break, bold, italic, code, code block, quote, list (numbered with its start, or bulleted), link, text. The components know these alone.
2. **`readMessage(text): MessageNode[]`**: the parser's tree into those; every other node is a text of its source characters. A depth over 12 is text too.
3. **`safeAddress(address): string | null`**: `http:`, `https:` and `mailto:` only. A link without one shows its source characters.
4. **`message-text.svelte`**: elements for each node, no `{@html}`. Links with `target="_blank"`, `rel="noopener noreferrer nofollow"` and the address as their tooltip. `dir="auto"` on each block. Long words break and code blocks scroll inside.
5. **`plainBeginning(text)`** for the list: one line without the marks, cut at a character.
6. **Attack texts** as one list in `message-text/attack-texts.ts`, for the unit tests here and Playwright in part 9: each leaves only known elements and no attribute that starts with `on`.
7. **Slow texts**: 10,000 characters of `[`, `*`, `>`, `_`, a backtick, `![` and of nested lists are read within a bound in a `*.timing.test.ts`. If one is over 50 ms on CI, show such a text as typed by a cheap look at it before the parser, and record the rule.
8. **A source test** finds no `{@html}` and no `innerHTML` below `features/discussions/`.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-10.1 and DS-10.3 have Vitest tests for each kind; DS-10.2's list and DS-10.5's texts have theirs.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A text with every format is shown again exactly as typed when it is edited: nothing here writes text.
- Tick this part in README Status and rewrite README Handoff.
