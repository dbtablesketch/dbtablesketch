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
- [x] Part 7 Opened in the app, and ready (2026-12-31, local only: no test has run yet, not pushed, no pull request, see Handoff)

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
- D22 (2026-12-31, part 7): an HTML file over 96 MiB is refused before a byte of it is read, with a message of its own. The number is worked out, not measured: 64 MiB of diagram that does not compress is 64.02 MiB with deflate's five bytes for each stored block (16 KiB counted), 85.4 MiB in base64url, and the page beside it has at most 20 KB. The rest is room for line breaks that another program put into the data. A test does the sum.
- D23 (2026-12-31, part 7): the reader looks for a `<template` tag with our attribute, in any case and with any quotes and spaces, and takes the text up to the next `<`, which must be `</template`. Nothing else of the file is looked at, so a page that is cut after the data still opens. There is no checksum: data that cannot be unpacked is "damaged", and data that unpacks to something else is refused by the file format's own check, as a wrong `.dbts.json` is.
- D24 (2026-12-31, part 7): every `.html` and `.htm` is taken, not only `.dbts.html`. Reason: EX-14.5's message for another HTML file, and a file that somebody renamed.
- D25 (2026-12-31, part 7): the bound of 64 MiB is `largestDiagramInFileBytes` in `largest-diagram-in-file.ts`, for images and HTML files. `bytesOfBase64Url` moved to `diagram-links/base64.ts` and reads the text in one walk with no copy of it; a snapshot link is read by it too. Reason: the old one made a list with an entry for every byte, and its check with a regular expression can run out of stack on such a text.

## Handoff

- Done: parts 1 to 7, all committed on `feat/files-with-the-diagram`. Part 7 is not pushed, by Local only. Part 7: a `.dbts.html` opens in the app from Open file, File > Open, a drop, the launchpad's Open a file and the Import dialog's Upload a file, as an image does, whatever its size up to the bound; another HTML file says "This file holds no diagram." Open, the launchpad, the start page and the Import dialog name HTML files in their texts.
- Left: for the adviser, push, open the pull request with `~/prefetch/dbtablesketch/files-with-the-diagram/body.md`, read the first CI run of the whole plan and fix what it finds, run the measurement of D7, then `gh pr ready`. The merge waits for 0.5.0. Of part 7's Done when, "every check passes" and `firstLoadGzipBytes` are open until then.
- Local checks of part 7: Prettier and ESLint find nothing in the changed files. The type check has only the 5 errors of before in `apps/web/src/lib/core/` (the WebAssembly modules are not built in this worktree). No Rust changed.
- **Which test proves which criterion** (none has run):
  - EX-13.1: `export-with-diagram-preview.spec.ts` (both pages, the keyboard and axe too), `tests/server/export-with-diagram.spec.ts`, `editor-export-source.test.ts`.
  - EX-13.2: `png-chunks.test.ts`, `write-diagram-into-image.test.ts`, `editor-export-source.test.ts`, `tests/e2e/export-with-diagram.spec.ts`.
  - EX-13.3: `editor-export-source.test.ts`, `tests/e2e/export-with-diagram.spec.ts`.
  - EX-13.4: `files-with-diagram.test.ts`, `create-new-diagram.test.ts`, `open-image-with-diagram.spec.ts` in `tests/e2e/` and in `tests/server/`.
  - EX-13.5: `read-diagram-from-image.test.ts`, `files-with-diagram.test.ts`, both `open-image-with-diagram.spec.ts`.
  - EX-13.6: `read-diagram-from-image.test.ts`, both `open-image-with-diagram.spec.ts`.
  - EX-13.7: `tests/server/export-with-diagram.spec.ts`.
  - EX-14.1: `write-diagram-html.test.ts`, `editor-export-source.test.ts`, `tests/e2e/export-html-file.spec.ts`, `export-with-diagram-preview.spec.ts`.
  - EX-14.2: `tests/e2e/open-html-file.spec.ts`.
  - EX-14.3: `site-address.test.ts`, `tests/server/export-html-file.spec.ts`.
  - EX-14.4: `write-diagram-html.test.ts`, `tests/e2e/open-html-file.spec.ts`.
  - EX-14.5: `read-diagram-html.test.ts`, `files-with-diagram.test.ts`, `tests/e2e/open-html-file-in-the-app.spec.ts`, `tests/server/open-html-file.spec.ts`.
  - EX-14.6: `write-diagram-html.test.ts`, `tests/e2e/export-html-file.spec.ts` (axe on the page in both themes is there too).
- **Not run yet, by file**. Everything named above, and the existing tests that go through changed code:
  - Vitest in `apps/web/src/lib/`: `snapshot-link.test.ts` (its reader of base64url is new), `preview-export-source.test.ts`, `import-flow.svelte.test.ts`, `diagram-storage-controller.svelte.test.ts`; `crates/dbtablesketch-wasm/tests/wasm-core.test.ts` (EX-11.4); the website's `product-facts.test.ts`, `feature-comparison.test.ts` and `landing-page.spec.ts`.
  - Playwright in `apps/web/tests/e2e/`: `export-dialog-formats.spec.ts`, `export-design-preview.spec.ts`, `core-wasm-export-loading.spec.ts` (PG-10.2), `export-every-format.spec.ts`, `export-images.spec.ts`, `offline-feature-tour.spec.ts`, and every spec that uses `dropFile`.
  - Playwright in `apps/web/tests/server/`: `diagrams-launchpad.spec.ts` (the label of Open a file is longer), `export-every-format.spec.ts`, `sharing-image.spec.ts`, `discussions-badges-hidden.spec.ts`, `discussions-in-documents.spec.ts`.
  - Not measured: `firstLoadGzipBytes` and `totalGzipBytes`, for any part. Part 7 adds one entry of the registry and longer texts to the first load; the reader and its messages are loaded on demand and by the idle prefetch.
- Look first at: the times of 1 second in `read-diagram-html.test.ts`, `read-diagram-from-image.test.ts` and EX-13.6 on a slow runner; the test with 2,000 tables in `open-html-file-in-the-app.spec.ts`; "unpacking stops at 64 MiB"; the Back test of `open-html-file.spec.ts`, which needs the navigation type `back_forward` for a `file://` page; `navigator.onLine` in an offline context; the attack fixture of `export-html-file.spec.ts`; and pixel comparisons of the start page, whose hint for a drop is longer.
- **What rests on D7, which is still not measured** (all in `page-script.ts`): going to an `http:` address from the disk, a long hash that arrives whole (open for WebKit; if not, lower the bound in `write-diagram-html.ts`, `fitsInLink`), a download from a `blob:` address (open for WebKit), and a script allowed by its hash from `file://`. The measurement in three browsers is in `~/prefetch/dbtablesketch/files-with-the-diagram/from-the-disk/`; `job.yml` there says how. Write its answers into D7. Playwright's WebKit on Linux is not Safari.
- For a change of the page: after every change of its script or style make the hashes again (D17). A kind of file that holds a diagram is one entry of `fileWithDiagramKinds` in `storage/files-with-diagram.ts`.
- Decisions: D7 to D25.
- Files: (part 7) in `apps/web/src/lib/`: `features/import-export/diagram-html/read-diagram-html.ts` and its test (new), `load-diagram-html.ts`, `features/import-export/largest-diagram-in-file.ts` (new), `diagram-in-image/read-diagram-from-image.ts` and its test, `features/diagram-links/base64.ts`, `snapshot-link.ts`, `i18n/diagram-in-html-messages.ts` (new), `en.ts`, `editor-messages.ts`, `storage/files-with-diagram.ts` and its test, `file-storage.ts`, `app-prefetch.ts`; in `apps/web/tests/`: `e2e/open-html-file-in-the-app.spec.ts` and `server/open-html-file.spec.ts` (new), `e2e/html-file-pages.ts`, `e2e/open-image-pages.ts`, `e2e/export-with-diagram-preview.spec.ts`, `server/diagrams-launchpad.spec.ts`; `CHANGELOG.md`. The landing page's comparison has had its two rows since parts 4 and 5.
- Open questions: none.
