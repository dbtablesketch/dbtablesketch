# Part 3: The same picture, of the right revision

## Goal

A picture that is drawn slowly is still the right one.

## Read first

1. This plan's README and part 2's Handoff.
2. PF-04 in `docs/plans/acceptance/07-platform.md`.
3. The files the Code section names.

## Known facts

- `ThumbnailUploader.#renderAndUpload(revision)` draws the diagram as it is when `render.get` is answered, which may be later than the revision it sends: PF-04.3 says that this may not be. The share image reads the stored document with its revision (`readPublicDocument`).
- While live there is no `PUT` of the document, and `revisionOf` follows the confirmed batches (`apps/web/src/lib/features/live/`).
- What the pictures looked like before is in the code of the merge base: draw it there once, or compare with the image export at the same settings, as SH-04.4's test does (`grep -rn SH-04.4 apps/web/tests`).
- Pictures of a comparison are made on CI only, never on the laptop.
- `renderInParts` answers tables of other parts as stubs beside the whole ones. The drawing leaves stubs out; anything that counts or compares objects has to do so too.
- The 60 seconds of PF-04.4 are the criterion's and stay. A first share image over 5 MiB is drawn twice (about 600 layers): read in the log of the `performance` job how long it takes, and write the time in Handoff. If it comes near 60 seconds, draw less (for example judge the size earlier) instead of waiting longer.
- A drawing that is given up has to stop at its next step as an overtaken share image does, and must not send its picture later. A `decode()` or a worker that never answers must not hold `flush` either: leaving the editor goes on after the limit, and the worker is ended.
- After a share image was given up the size that fitted last stays known, and the sender is free for the next change.
- Begin with the check runs of `7b94b175`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/thumbnails/thumbnail-uploader.ts`, `diagram-thumbnail-image.ts`, `apps/web/src/lib/features/sharing/share-image-sender.ts`, their Vitest files, `apps/web/tests/server/pictures-of-a-revision.spec.ts`, `apps/web/tests/server/pictures-look.spec.ts` (new).

1. **The revision of a drawing** is read together with its data, and sent with it.
2. **60 seconds at most** for one drawing; then, as after a failure, it is given up without a word, and the next change draws again.
3. **The look**: the online shop, and a diagram with groups, notes, enums and hand-shaped lines; both pictures, with their sizes and formats.
4. **A table added while a picture is drawn** is not in that one and is in the next.

## Steps

1. `git pull` on `feat/large-diagram-pictures`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PF-04.2, PF-04.3 and PF-04.4 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A picture that hangs keeps nobody from leaving the editor.
- Tick this part in README Status and rewrite README Handoff.
