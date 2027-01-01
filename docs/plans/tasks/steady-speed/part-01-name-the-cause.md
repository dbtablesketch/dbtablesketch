# Part 1: A miss names its cause

## Goal

The log of a missed attempt says whether a garbage collection, the app's own work or a slow machine made the long task, and there are enough runs to tell.

## Read first

1. This plan's README.
2. Issue #1485 with its comments (`gh issue view 1485 --comments`).
3. `apps/web/tests/server/long-task-steps.ts` and `apps/web/tests/performance/canvas-speed-pages.ts` (`longestTaskWorkOf`, `savedTraceCategories`, `installFrameRecorder`).
4. The files the Code section names.

## Known facts

- The traced runs are made apart from the attempts that count, so no failed attempt was ever traced. A passed run's trace has a task of 138 ms that is `MajorGC` alone, 125 of it `V8.GC_MC_MARK_WEAK_CLOSURE_EPHEMERON_MARKING` and 75 `V8.GC_MC_MARK_EMBEDDER_TRACING`; another passed run has one of 107 ms (`perf-ok-164107988207.txt`). The failed attempts of AI-03.4 had one frame of 144 ms with 135 and 137 ms in `FrameRequestCallback`. That the two are the same is likely and not proven.
- Ephemerons are the entries of a `WeakMap`. Who makes many of them (the app, Svelte, a library, the test's own recorder) is not known.
- In the traces of PR-03.7 the longest task is `V8.InvokeApiInterruptCallbacks` (157 and 192 ms) with nothing styled. That may be the start of the trace itself and not the app: find out, since the log misleads if so.
- `Worker.onmessage` in the log of long frames counts what runs as microtasks after the message too, so also the code that awaited the answer.

## Code

Files: `apps/web/tests/server/long-task-steps.ts`, `apps/web/tests/performance/canvas-speed-pages.ts`, `assistant-speed.spec.ts`, `review-speed.spec.ts`, `canvas-speed.spec.ts`, a new helper `apps/web/tests/performance/garbage-collections.ts`, `.github/workflows/ci.yml` (the temporary job).

1. **Collections of a counted attempt.** Try a trace with the garbage collector's categories alone (`browser.startTracing(page, { categories: ["v8", "disabled-by-default-v8.gc"] })`, the fewest that show `MajorGC` with its time and its reason) around each counted attempt. Compare attempts with and without it on the same runner first: if it makes the tasks longer, log the heap's size at each step instead (`Performance.getMetrics` through CDP, `JSHeapUsedSize`) and say so in Handoff.
2. **One line for each long task** of an attempt: its length, the collections inside it with their kind and reason, and what is left without them. `describeCollections(events, longTasks)` in the new helper, with a test of its own that reads a small saved list of events.
3. **The machine's speed**: `timeFixedWork(page)`, a fixed piece of work in the page (parse and write one JSON text of a fixed size, some 20 ms on a fast runner), timed before and after each of the three tests, logged with the processor. It decides nothing, it is for reading.
4. **The sampling job**, temporary (D2): `speed samples` in `ci.yml`, a matrix of 8 runners, each with `--repeat-each=3` of the three tests alone (`-g "AI-03.4 a text|PR-03.7|PF-01.5"`), `fail-fast: false`. It is not in the `needs` of `passed` and not a required check. Everything else of `performance` stays.
5. Read the 24 repeats: a table in Handoff with the processor, the fixed work's time, passed or missed, and the cause of each miss.

## Steps

1. `git pull` on `feat/steady-speed`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The log of each counted attempt of the three tests names the collections in its long tasks.
- Handoff has the table of the samples, with the cause of each miss or that none was missed.
- No limit, no attempt and no size of a measurement changed.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
