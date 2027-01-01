# Part 2: Firefox and Safari

## Goal

Somebody on a Mac with Safari, or anywhere with Firefox, has an app that works, and is told of what their browser cannot do.

## Read first

1. This plan's README and part 1's Handoff.
2. Part 1's Handoff.
3. `docs/wiki/editor/saving.md`: what it says of browsers.
4. The files the Code section names.

## Known facts

- Firefox and Safari have no File System Access API, so linked files and folders do not exist there and Save as downloads (PG-09.2, PG-09.8).
- WebMCP is Chromium's alone, and so is installing the app from the browser's own button in part.
- Playwright's WebKit is close to Safari and not the same; its build for macOS is the closest.

## Code

- Projects `firefox` (Linux) and `webkit` (macOS, and Linux if Macs are short) in the workflow of part 1, with every spec of `app` but those of features the browser does not have, listed with the reason.
- Look above all at: copy and paste, downloads, drag and zoom on the canvas with wheel and touchpad, exported PNG and SVG with fonts, the WASM core in its worker, IndexedDB, the service worker, full screen in presenting, and the code editor.
- Mend what fails. What a browser cannot do is said in the app where it matters and in the docs.

## Steps

1. `git pull` on `feat/every-platform`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both engines pass, and the list of what each cannot do agrees with the docs
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
