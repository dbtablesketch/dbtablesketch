# Part 1: In the design preview

## Goal

The owner can see avatars with photos and try a file of their own before the server knows any.

## Read first

1. This plan's README.
2. AC-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D40 in `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- Avatars today: `apps/web/src/lib/features/presence/people-avatars.svelte` (initials and a color of the person's number), `apps/web/src/lib/features/accounts/account-menu.svelte` (own initials). `apps/web/src/lib/features/presence/initials.ts` makes them. Discussions, a team's members, Manage access and the Users page show names: look which of them have initials, and give an avatar only where there is room without moving anything else.
- The settings pages have previews under `/design-preview/`, `preview-sign-in.svelte` and others in `apps/web/src/lib/features/design-preview/`: look which one shows the account page, else add one.
- The people of previews are Shibbir, Raihan, Rezaul, Minhaz and Shakib. Their photos are drawn shapes made for this, not pictures of people.
- `createImageBitmap` turns a photo as the camera held it (`imageOrientation: "from-image"`), and rejects what the browser cannot show. `apps/web/src/lib/features/canvas-ui/image-export/` writes pictures from a canvas already.
- A picture of 5 MB can have 100 megapixels: `createImageBitmap` with `resizeWidth` and `resizeHeight` keeps the memory small. An SVG can be shown by a browser and is refused by its type and by its first bytes.

## Code

Files: `apps/web/src/lib/components/person-avatar.svelte`, `apps/web/src/lib/features/accounts/small-photo.ts` with its test, `profile-photo-section.svelte` (new), `account-menu.svelte`, `apps/web/src/lib/features/presence/people-avatars.svelte`, `apps/web/src/lib/i18n/profile-photo-messages.ts` (new), the previews, `apps/web/tests/e2e/profile-photo-preview.spec.ts` (new).

1. **`PersonAvatar`**: `{ name, colorNumber?, photoAddress, size }`; the photo over the initials, gone when it fails to load; the name stays with whoever uses it.
2. **`makeSmallPhoto(file)`** answers the JPEG of 256 by 256 or a reason: too large, no picture, not readable. Quality goes down in steps when it is above 64 KiB.
3. **The section** by props: the avatar large, Upload photo, the look before Save, Change, Remove, the reason in words.
4. **The previews** with photos in each place of AC-07.6 that the preview has.

## Steps

1. `git pull` on `feat/profile-photo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `makeSmallPhoto` has Playwright tests in the preview with a wide, a tall, a turned and a see-through picture, a GIF, an SVG, a text file named `.png`, and a file of 5 MB and one byte.
- Nothing moved where an avatar was before: the parity tests pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The fixtures are small files in the repository, but for the large one, which the test makes.
- Tick this part in README Status and rewrite README Handoff.
