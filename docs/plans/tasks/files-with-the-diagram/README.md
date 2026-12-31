# files-with-the-diagram Images and an HTML file that hold the diagram (#419)

Task A10 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a picture of a diagram can be opened as the diagram again, and one HTML file opens the app with a diagram for somebody who has no account.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue files-with-the-diagram part N from docs/plans/tasks/files-with-the-diagram/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/files-with-the-diagram` | 2026-12-30 |
| Branch | `feat/files-with-the-diagram` from `feat/docs-in-the-palette` (local) at `49a807fd` | 2026-12-30 |
| Commits | `<type>:[#419] summary` | 2026-12-30 |
| Pull request | none yet, see Local only below | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #419 (EX-13) and #420 (EX-14); part sub-issues #1465 to #1471 (label `part`) | 2026-12-30 |
| Criteria | EX-13.1 to EX-13.7, EX-14.1 to EX-14.6 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/files-with-the-diagram`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#419] merge develop into feat/files-with-the-diagram"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/files-with-the-diagram/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- What holds the diagram is the bytes the JSON export writes for the scope (EX-06.1), and nothing else: no second writer of a document.
- Whatever comes from a file is untrusted: sizes are checked before memory is taken, unpacking stops at the bound, nothing from it is drawn, parsed as HTML or put into an address unencoded.
- Only the export dialog's own writer puts a diagram into a picture. `rasterizeSvgLayers`, which draws thumbnails and share images, is never given one.
- The dialog is one component that the design preview and the editor share: the preview shows the option and the format first, and nothing waits for the owner's look.
- New code that only an export or an opened file needs is loaded with it, so `firstLoadGzipBytes` holds without a change of its budget.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends. The last part writes the pull request's description to `~/prefetch/dbtablesketch/files-with-the-diagram/body.md`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-dialog-of-the-preview.md` | opus | #1465 | The option and the format in the export dialog of the design preview, and what a WebKit browser does with a page from the disk (EX-13.1's and EX-14.1's look) |
| 2 | `part-02-a-picture-that-holds-it.md` | opus | #1466 | The writer for PNG and SVG, in the editor (EX-13.1 to EX-13.3, EX-13.7) |
| 3 | `part-03-read-with-suspicion.md` | opus | #1467 | The reader for PNG and SVG with its refusals (EX-13.5, EX-13.6's reading half) |
| 4 | `part-04-opened-everywhere.md` | opus | #1468 | Open, drop and the server's Open a file take an image (EX-13.4, EX-13.6) |
| 5 | `part-05-one-html-file.md` | opus | #1469 | The writer of `<diagram>.dbts.html`, with its address and its safety (EX-14.1, EX-14.3, EX-14.6) |
| 6 | `part-06-from-the-disk-to-the-app.md` | opus | #1470 | The file goes to the app with the diagram, or says what to do (EX-14.2, EX-14.4) |
| 7 | `part-07-opened-in-the-app-and-ready.md` | opus | #1471 | The HTML file opened in the app itself, the texts, the keyboard, the pull request ready (EX-14.5) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 In the dialog of the preview (2026-12-31, no test and no measurement has run yet, see Handoff)
- [x] Part 2 A picture that holds it (2026-12-31, no test has run yet, see Handoff)
- [x] Part 3 Read with suspicion (2026-12-31, no test has run yet, see Handoff)
- [x] Part 4 Opened everywhere (2026-12-31, no test has run yet, see Handoff)
- [x] Part 5 One HTML file (2026-12-31, no test has run yet, see Handoff)
- [x] Part 6 From the disk to the app (2026-12-31, no test has run yet, see Handoff)
- [ ] Part 7 Opened in the app, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/files-with-the-diagram`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the picture is made first, by the browser as today, and the chunk or element is put into the finished file. Reason: the pixels are then the same with and without it by construction (EX-13.2).
- D3 (2026-12-30, adviser): PNG has one `iTXt` chunk before `IEND`, with the compression flag set and method 0 (zlib), which `CompressionStream("deflate")` writes; SVG has one element of our own namespace in `<metadata>` with the same bytes in base64. Reason: D33, and both are what the formats' own standards have for this.
- D4 (2026-12-30, adviser): an SVG is read by looking for that one element in the text, never by a parser of XML. Reason: entities that grow, scripts and outside images are then only letters (EX-13.6).
- D5 (2026-12-30, adviser): a file that holds a diagram becomes a new diagram through the way a snapshot link's document does (`copyDocument`), with an id of its own and no file handle. Reason: EX-13.4; Save never writes over the picture.
- D6 (2026-12-30, adviser): the bound of 64 MiB (EX-13.5) is for what is unpacked. The snapshot link keeps its own of 10 MiB.
- D7 (2026-12-31, part 1): a page from the disk in the three browsers, read and **not measured** (verify): part 6 relies on it only after the measurement in Handoff has run.
  - It may go to an `http:` address with `location.replace`, in all three (verify). The HTML standard's navigate steps show no rule against a page of the scheme `file`, but no browser's own documentation was found that says so. Source: https://html.spec.whatwg.org/multipage/browsing-the-web.html
  - A hash of 60,000 characters arrives whole. Chromium: yes (verify), an address may have 2,097,152 characters (`kMaxURLChars`, https://github.com/chromium/chromium/blob/main/url/url_constants.h). Firefox: yes (verify), 1,048,576 (`network.standard-url.max-length`, https://github.com/mozilla-firefox/firefox/blob/main/modules/libpref/init/StaticPrefList.yaml). WebKit: open (verify), no number of its own was found; articles say 80,000 and one says about 8,000.
  - A script allowed by its hash in a `<meta>` policy runs from `file://`, in all three (verify). The policy's standard has the `<meta>` element as a way to give a policy (https://www.w3.org/TR/CSP3/, 3.3), and WebKit names hashes for scripts among what it supports (https://webkit.org/blog/6830/a-refined-content-security-policy/). None of them speaks of `file://`.
  - A download from a `blob:` address works there. Firefox: yes since version 54 (https://bugzilla.mozilla.org/show_bug.cgi?id=1329822, fixed and verified). Chromium: probably (verify), that report only says that its `blob:` addresses of a file are `blob:null/...`. WebKit: open (verify), nothing was found about it.
  - Part 6's way stays as planned, since no source says no. The two open ones are WebKit's: the long hash and the download.
- D8 (2026-12-31, part 1): the dialog shows the option only when its source has `includesDiagramAtFirst`, and the address only when it has `htmlFileAddress`. The editor has neither yet; parts 2 and 5 add them and then make both required. Reason: no unfinished option in the editor, and no name of a page in the dialog.
- D9 (2026-12-31, part 2): the names in the files, which never change once released (`diagram-in-image-format.ts`): the PNG chunk's keyword is `dbtablesketch`, with no language and no translated keyword; the SVG's element is `<dbtablesketch:diagram xmlns:dbtablesketch="https://github.com/shibbirweb/dbtablesketch">`, in one `<metadata>` right before `</svg>`, holding plain base64 of the zlib bytes. Reason: the repository's address is ours and outlives a move of the website.
- D10 (2026-12-31, part 2): the writer is loaded with the first export that needs it and by the idle prefetch (`app-prefetch.ts`). Reason: PG-10.2, PNG and SVG are downloaded with the network gone too.
- D11 (2026-12-31, part 3): the SVG is walked once as text, tag by tag, with comments, CDATA and the document type passed over, and our element is told by its namespace, whatever its prefix. Reason: it finds an element that another program wrote again, tells a file that was cut from one without a diagram, and D4 still holds: nothing is parsed into a document, no entity is replaced.
- D12 (2026-12-31, part 3): the messages are in `diagram-in-image-messages.ts` in place of `en.ts`, which is in the first load. `wrong_checksum` also stands for data of ours that cannot be unpacked (zlib has a checksum of its own) or is no base64.
- D13 (2026-12-31, part 4): an image file over 256 MiB is refused before a byte of it is read, with a message of its own. The number is worked out, not measured: a PNG of 25 megapixels has at most 100 MB of pixels, and with 64 MiB of diagram that does not compress it is about 168 MB. In an SVG those 64 MiB are 89.5 MB of base64, which leaves about 179 MB for a drawing that is estimated at 65 to 100 MB for such a diagram.
- D14 (2026-12-31, part 4): the diagram is taken out where a file from the computer is read (`openedFileFromFile`), not in each place that opens one. What comes out is an `OpenedFile` with `isTakenOut`, without a handle. Reason: Open, both drops, the launchpad and the Import dialog all go through it, `diagram-editor.svelte` is not touched, and a refused image is a message with nothing opened, on an open diagram too, where a wrong `.dbts.json` opens the Import dialog.
- D15 (2026-12-31, part 4): Open makes the document a draft with `copyDocument` (D5), which on a server only Save stores. The launchpad's Open a file creates it on the server at once under a new id, as it does with a `.dbts.json`. The Import dialog gets the document as it is, since an import gives new ids itself.
- D16 (2026-12-31, part 5): the document stands in `<template data-dbtablesketch-diagram>`, once, as a snapshot link's data (`deflate-raw`, base64url: `snapshotDataOf`). A browser parses a template's content and never draws or runs it, and the policy is about scripts, styles and what is loaded, so it has nothing to refuse there. Reason for the same data as a link: the page's script puts it behind the `#` as it is, with no compression in the file, and `readSnapshotData(data, bound)` reads it. The attribute's name never changes once released (`diagram-html-format.ts`).
- D17 (2026-12-31, part 5): the hashes of the script and the style are constants beside them in `page-script.ts`, not made while the file is written. Reason: `crypto.subtle` is missing on a page without HTTPS, as a self-hosted server in a home network is. `write-diagram-html.test.ts` makes both again from the written file. `bun ~/prefetch/dbtablesketch/files-with-the-diagram/page-hashes.ts <path of page-script.ts>` prints them after a change.
- D18 (2026-12-31, part 5): `staticAppAddressFor` (`site-address.ts`) is EX-14.3's address: in static mode the app itself, also where it is on no site of its own, for which `siteAddressFor` gives the published one; on a server `app/` on its site.
- D19 (2026-12-31, part 6): the page as written promises only what holds without JavaScript: its link says "Open DBTableSketch" and has the app's address alone, and Save the diagram is hidden. The script changes the link's text, puts the diagram behind its `#` and shows the parts that hold (`pagePartIds`). Reason: EX-14.4, with no text of the page in the script.
- D20 (2026-12-31, part 6): the page goes on by itself with `location.replace` when the diagram fits a link, `navigator.onLine` is true and the page was not reached with Back or Forward (the `type` of the browser's navigation entry). A page restored whole does not run its script again. Reason: no loop between the file and the app; a reload goes on again, which is what a reload asks for.
- D21 (2026-12-31, part 6): a diagram over 10 MiB (`largestSnapshotBytes`) also counts as too large for a link, however short its link is. Reason: the app unpacks no more than that from a link, so the file would open a problem and no diagram.

## Handoff

- Done: parts 1 to 6, committed and not pushed. Part 6: opened from the disk, the HTML file goes to the app by itself, which opens the diagram as a new one that is not saved (D20). Its page stays when the diagram is too large for a link, without a network, without JavaScript and after Back, and says what to do. Save the diagram gives `<diagram>.dbts.json`, the bytes of the JSON export, with no network needed; for a damaged file it says so. `writeDiagramHtml` takes a `documentFileName` for it.
- Before that, part 5: Export > Code > HTML file works in the editor. `writeDiagramHtml(document, { appAddress, name, tableCount })` gives one page with the name, the number of tables, what the file is, the address and a button. A diagram whose link is over 64,000 characters has a button that opens the app alone, and the page says to click Open file there and choose this file. Without the diagram's data the file is about 5 KB. The design preview still says that the format comes with the editor.
- Before that, part 4: a PNG or SVG that holds a diagram opens from Open file, File > Open, a drop on either start page, the launchpad's Open a file and the Import dialog's Upload a file; dropped on an open diagram it goes to the Import dialog, with Shift held into a new tab. Part 3: `readDiagramFromImage(bytes)` gives `{ ok: true, document }` or `{ ok: false, reason, message }`. `readUpTo` moved from `snapshot-link.ts` to `read-up-to.ts` beside it, unchanged. Of part 2: in the editor PNG and SVG hold the diagram when Include the diagram is on: on in static mode, on `/draw` and for a public diagram, off for one that is private, not saved on the server yet, or no longer this person's. The document and the drawing are asked for together. When the diagram cannot be put in, nothing is downloaded and the dialog says so.
- Local checks: Prettier and ESLint find nothing. The type check has only the 5 errors of before in `apps/web/src/lib/core/` ("Cannot find module './wasm-modules/...'"): the WebAssembly modules are not built in this worktree. No Rust changed.
- **Not run yet**, of part 6: `tests/e2e/open-html-file.spec.ts` (new: EX-14.2, EX-14.4), the two EX-14.4 tests of `write-diagram-html.test.ts`, and the lines about the saved file's name in `editor-export-source.test.ts` (EX-14.1). Changed with it: `tests/e2e/export-html-file.spec.ts`, whose pages from the disk are now offline so that they stay, and `tests/server/export-html-file.spec.ts`. Look first at the Back test, which needs the navigation type `back_forward` for a `file://` page, and at `navigator.onLine` in an offline context.
- **What rests on D7, which is still not measured** (all in `page-script.ts`): `location.replace(openLink.href)` on "may go to an `http:` address"; `openLink.href += ...` on "a long hash arrives whole" (open for WebKit; if not, lower the bound in `write-diagram-html.ts`, `fitsInLink`); `URL.createObjectURL` in `saveDiagram` on "a download from a `blob:` address" (open for WebKit); all of it on "a script allowed by its hash runs from `file://`". If the page cannot go on by itself, the button still takes the diagram along; if nothing is saved, the page says to choose this file with Open file. Without the script the button opens the app alone, and then no text says why, since `<noscript>` shows only when JavaScript is off.
- **Not run yet**, of part 5: `write-diagram-html.test.ts` (new: EX-14.1, EX-14.6), `site-address.test.ts` (EX-14.3), the two new tests of `editor-export-source.test.ts` (EX-14.1) and its EX-11.3 without the exception, `tests/e2e/export-html-file.spec.ts` (new: EX-14.1, EX-14.6, axe), `tests/server/export-html-file.spec.ts` (new: EX-14.3), `export-with-diagram-preview.spec.ts`. Existing tests through the changed code: `snapshot-link.test.ts` and `write-diagram-into-image.test.ts` (base64 is in `diagram-links/base64.ts` now), `preview-export-source.test.ts`, `core-wasm-export-loading.spec.ts` (PG-10.2, the HTML file offline too), both `export-every-format.spec.ts`, `discussions-in-documents.spec.ts`, and the website's `product-facts.test.ts`, `feature-comparison.test.ts` and `landing-page.spec.ts` (one format more). Look first at the attack fixture, whose names go through the whole app before they are exported. Nobody has seen the page in a browser yet.
- **Not run yet**, of part 4: `files-with-diagram.test.ts` (new), the new test of `create-new-diagram.test.ts`, `tests/e2e/open-image-with-diagram.spec.ts` (new: EX-13.4, EX-13.5's "nothing opens", EX-13.6) and `tests/server/open-image-with-diagram.spec.ts` (new). Look first at the two limits of 1 second in EX-13.6 on a slow runner, and at the round trips, which compare whole documents. Existing tests through the changed code: `diagrams-launchpad.spec.ts` (the label of Open a file is longer), every spec that uses `dropFile` (it now goes through `dropBytes`), `import-flow.svelte.test.ts`, `diagram-storage-controller.svelte.test.ts`, `offline-feature-tour.spec.ts` and the website's `feature-comparison.test.ts`. The start page's hint for a drop is longer, which a pixel comparison may show.
- **Not run yet**, of part 3: `read-diagram-from-image.test.ts` (EX-13.5, and EX-13.6's reading half), and `snapshot-link.test.ts` and `png-chunks.test.ts`, whose code was moved around. Look first at the tests "20 MB of ... are answered within a second" (a time on a runner) and "unpacking stops at 64 MiB" (it counts what leaves the `DecompressionStream`, at most 66 MiB).
- **Not run yet**, of part 2: `png-chunks.test.ts`, `write-diagram-into-image.test.ts`, the three new tests of `editor-export-source.test.ts` (EX-13.1 to EX-13.3), `tests/e2e/export-with-diagram.spec.ts`, `tests/server/export-with-diagram.spec.ts` (new) and `export-with-diagram-preview.spec.ts`, whose option tests now run on both pages. Existing tests that go through the changed code: `core-wasm-export-loading.spec.ts` (PG-10.2, every format offline), `export-every-format.spec.ts`, `export-images.spec.ts`, `sharing-image.spec.ts`, `discussions-badges-hidden.spec.ts`.
- **Not run yet**, of part 1: `export-dialog-formats.spec.ts` (EX-11.1), `export-design-preview.spec.ts`, `preview-export-source.test.ts`, `editor-export-source.test.ts` (EX-11.3) and `crates/dbtablesketch-wasm/tests/wasm-core.test.ts` (EX-11.4). `firstLoadGzipBytes` and `totalGzipBytes` were not measured for any part; part 4 adds the small registry `files-with-diagram.ts` to the first load, and the reader is loaded on demand.
- **For the adviser, before part 6**: the measurement in three browsers is ready in `~/prefetch/dbtablesketch/files-with-the-diagram/from-the-disk/` and has never run; `job.yml` there says how. Write its answers and the run into D7. Playwright's WebKit on Linux is not Safari: a yes there is a strong hint, no proof.
- Checked by the adviser on the commit `2c38846c` (part 5), read against EX-14.1, EX-14.3 and EX-14.6: nothing was found. No test of it has run, nobody has seen the page in a browser, and the measurement of D7 has not run.
- Left: part 7.
- For a change of the page: after every change of the script or the style make the hashes again (D17). The texts are in `i18n/diagram-html-messages.ts`. `tests/e2e/html-file-pages.ts` has the steps: `exportAs`, `putOnDisk`, `openFromDisk` and `openFromDiskOffline`.
- For part 7: the page already says that Open file takes the `.dbts.html` (`tooLargeForLink`, and `saveDetail` on every page), which is true only with part 7. Read the data as text between `<template data-dbtablesketch-diagram>` and `</template>`, then `readSnapshotData(data, 64 MiB)`; deflate-raw has no checksum, so damaged data shows as null or as a document that cannot be read. `bytesOfBase64Url` in `snapshot-link.ts` was made for short links: look at its memory for 64 MiB.
- Also for part 7: a kind of file that holds a diagram is one entry of `fileWithDiagramKinds` in `apps/web/src/lib/storage/files-with-diagram.ts`: its extensions by media type, and `takeOut(file)`, which looks at `file.size` itself, reads and answers the document or a message. The open window, the launchpad, the Import dialog and every drop then take it. Kinds are told by the end of the name. The texts that name the extensions are `dropFileHint`, `launchpad.starts.open_file` and `fileOpening.notOpenable` in `en.ts`, and `uploadDetail` in `editor-messages.ts`. `tests/e2e/open-image-pages.ts` has the steps to reuse, `withAttacks` and `watchForDrawnImages` among them.
- Decisions: D7 to D21.
- Files: (part 6) `page-script.ts`, `write-diagram-html.ts` and its test in `features/import-export/diagram-html/`, `diagram-html-messages.ts`, `editor-export-source.ts` and its test, `CHANGELOG.md`, `tests/e2e/html-file-pages.ts` and `open-html-file.spec.ts` (new), both `export-html-file.spec.ts`. (part 5) in `apps/web/src/lib/`: `features/import-export/diagram-html/` (new), `i18n/diagram-html-messages.ts` and `features/diagram-links/base64.ts` (new), `snapshot-link.ts`, `site-address.ts`, `app-info.ts`, `app-prefetch.ts`, `editor-export-source.ts`, `editor-written-formats.ts`, `export-source.ts`, `export-dialog.svelte`, `diagram-editor.svelte` (one line and its import), `preview-export-source.ts`, `editor-messages.ts`; `CHANGELOG.md`, `website/lib/landing/product-facts.ts`, `feature-comparison.ts`, and the tests above. (part 4) `apps/web/src/lib/storage/files-with-diagram.ts` (new) and `file-storage.ts`, `load-diagram-from-image.ts` (new) and `read-diagram-from-image.ts`, in `features/diagrams/` `open-file-command.ts`, `create-new-diagram.ts`, `launchpad-dialog.svelte` and `file-drop-target.svelte`, `import-flow.svelte.ts`, `import-source-step.svelte`, `app-prefetch.ts`, `en.ts`, `editor-messages.ts`, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`. (part 3) in `apps/web/src/lib/features/import-export/diagram-in-image/`: `read-diagram-from-image.ts` with its test, `diagram-text-in-svg.ts`, `png-chunks.ts` (`walkPngChunks`, one chunk at a time, and `startsAsPng`); `features/diagram-links/read-up-to.ts`, `i18n/diagram-in-image-messages.ts`. (part 2) `apps/web/src/lib/features/import-export/diagram-in-image/` (new), `editor-export-source.ts`, `export-source.ts`, `export-dialog.svelte`, `diagram-editor.svelte`, `app-prefetch.ts`, `editor-messages.ts`, `CHANGELOG.md` and the tests above.
- Open questions: none.
