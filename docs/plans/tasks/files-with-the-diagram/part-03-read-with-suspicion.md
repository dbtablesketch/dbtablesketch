# Part 3: Read with suspicion

## Goal

Any file can be handed to the reader, and only a whole, honest one gives a diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. EX-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `readUpTo` in `apps/web/src/lib/features/diagram-links/snapshot-link.ts` stops a stream at a bound: share it, do not copy it.
- A length in a PNG may say 4 GB. The CRC of our chunk is checked before it is unpacked, and of the other chunks too, since "has a wrong checksum" is about the file.
- After unpacking, `describeDiagramFile` (`apps/web/src/lib/storage/diagram-summary.ts`) and the core judge the document, with their own messages for a newer version and an invalid one.
- An SVG that another program saved again may have other quotes, spaces, a prefix or line breaks inside the base64. Read what the standard allows for our one element, and say honestly "holds no diagram" for the rest.
- A test file for each refusal is made in the test from a good one, so no binary file goes into the repository.
- D9 has the names in the files, for good: the reader takes exactly these, whatever prefix another program gave the namespace.
- Two of our chunks or elements are `several`; so is one of ours beside a second `<metadata>` with one. A chunk of another program is passed over, whatever it holds.
- Work locally: nothing is pushed yet (README, Local only for now), though GitHub has runners again. Another session works on the assistant's panel and the review of changes: leave those alone. This part needs no `cargo` command.

## Code

Files: `apps/web/src/lib/features/import-export/diagram-in-image/read-diagram-from-image.ts` and its test (new), `apps/web/src/lib/features/diagram-links/snapshot-link.ts` or a shared file for `readUpTo`, `apps/web/src/lib/i18n/en.ts`.

1. **`readDiagramFromImage(bytes)`** tells PNG and SVG by their content, not by the name, and gives the document or one of the reasons: `none`, `cut_short`, `wrong_checksum`, `several`, `too_large`, each with its message.
2. **Time**: an SVG of 20 MB with many nearly right starts is read or refused within a second; no expression that backtracks.
3. **Tests** for each reason, and for a PNG whose `iTXt` has another program's keyword, which is no diagram and no error.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-13.5 has a test that names it, with a file for each reason.
- Unpacking stops at the bound: a test counts the bytes that were read of a file that unpacks to more.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No byte of a file is used as a length without a check against what is left.
- Tick this part in README Status and rewrite README Handoff.
