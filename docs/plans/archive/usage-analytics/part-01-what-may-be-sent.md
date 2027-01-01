# Part 1: What may be sent

## Goal

One small module decides whether anything is counted and can send nothing but fixed names.

## Read first

1. This plan's README.
2. `docs/plans/acceptance/README.md`, how a feature and its criteria are written, and `docs/plans/acceptance/08-distribution-website.md`, WS-02 and WS-10.
3. `packages/file-format/package.json` and how the app and the website import a package (`grep -rn "@dbtablesketch/file-format"`).
4. `apps/web/src/lib/storage/storage-names.ts` and its test.
5. The files the Code section names.

## Known facts

- WS-09 is not used. The new feature is WS-11 Usage analytics, Phase 4b.
- The roadmap's issue for it is #1568: put the number into `scripts/roadmap/roadmap-issue-numbers.json` only if the sync's own code allows a known issue to be named there; otherwise say in Handoff that the adviser has to run the sync and close the double.
- `docs/wiki-coverage.json` needs an entry for every feature (WS-03.4, `scripts/wiki-coverage.ts`).
- The website is React, the app is Svelte 5: the package has no component and no dependency.
- Google's tags read from `window.dataLayer`, an array. Consent is told with `gtag('consent', 'default', {...})` and `'update'`, where `gtag` pushes its `arguments` object and not an array.

## Code

Files: new `packages/usage-analytics/` (`package.json`, `src/index.ts`, `src/choice.ts`, `src/send-usage.ts`, `src/load-container.ts`, tests), `docs/plans/acceptance/08-distribution-website.md`, `docs/plans/acceptance/README.md`, `docs/plans/02-feature-inventory.md`, `docs/plans/03-feature-scope.md`, `docs/wiki-coverage.json`, `docs/plans/04-decisions.md` (a new decision, D41, in a few lines).

1. **The criteria**, in these words or better ones:
   - WS-11.1 Only the published website and its app have usage analytics, and only with both IDs set. A build for a server, a development build, a pull request's build and a build without an ID have no bar, load no code of it and ask Google for nothing.
   - WS-11.2 Before the visitor agrees nothing is asked of Google and no cookie is set. One question, for the website and the app together, with Accept and No thanks side by side and equally easy; the keyboard reaches it, axe finds nothing on it, and it covers no control of the editor. Embeds and a browser with Global Privacy Control are not asked and not counted.
   - WS-11.3 The choice can be changed at any time, from the website's footer and the app's Preferences. Taking it back stops the counting at once and deletes the cookies it set.
   - WS-11.4 Only names from fixed lists are sent: the page or tool, and the action with its kind. A diagram's name, id and content, a page's title, what follows `?` or `#` in an address, and where on our own site somebody came from are never sent.
   - WS-11.5 The container's settings are in the repository as a file that Tag Manager imports, and a test checks that its tags read only what WS-11.4 allows.
   - WS-11.6 A page of the website says what is counted, with what, which cookies there are and how to change the choice.
   - WS-02.2 names the exception: after the visitor agrees.
2. **The choice**: `readChoice`, `keepChoice` and `shouldAsk` over a storage that is passed in (blocked storage counts as No thanks for this visit), under one name that the app's list of stored names gets too.
3. **The lists**: `pageNames` and `actionNames` as constant objects, types from them, for example `home`, `docs`, `download`, `changelog`, `diagram list`, `diagram editor`, `tools: sql to diagram`, `tour`; and `diagram created`, `imported`, `exported`, `saved`, `shared link opened`, `tour started`, `tour finished`, `app installed`, each with the fixed kinds it can have (the dialect, the format, the template's own name for the five templates we ship). A docs page is its path in the docs, which is ours and holds nothing of a person.
4. **The sender**: `countPage(name)` and `countAction(name, kind)` take only those types, push plain values to `dataLayer`, and do nothing without a choice. `page_address` is made from our domain and the name, never from `location`. The referrer is passed on only as the origin of another site.
5. **The container's loader**: checks both IDs by their form, tells Google's consent defaults (all denied), then the update for `analytics_storage`, puts the measurement ID into the data, and adds the script once.
6. **Unit tests** for all of it, with a test that every function refuses at run time too what is not in the lists.

## Steps

1. `git pull` on `feat/usage-analytics`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `bun scripts/acceptance.ts` has no problem with WS-11 in the files and its criteria not ticked.
- The package's unit tests name WS-11.1, WS-11.3 and WS-11.4.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
