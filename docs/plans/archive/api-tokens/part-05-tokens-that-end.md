# Part 5: Tokens that end

## Goal

A token never outlives the right it stands for.

## Read first

1. This plan's README and part 4's Handoff.
2. AP-01.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, Tokens end like the right they stand for, and People from a provider.
4. The files the Code section names.

## Known facts

- TM-08.8 lets the admin turn password sign-in off, and an account from the provider may have no password: both count as "cannot sign in with a password". Admins may be left out of TM-08.8: look in `features/single_sign_on/` before writing the rule.
- Whether the time of a person's last sign-in is stored apart from their sessions, which end and are deleted: look at the identity's table. If not, it needs a column, written at each sign-in at the provider.
- `features/audit/daily_clean_up.rs` is the pattern for a daily task with a clock that tests replace; `features/after_answer.rs` runs work behind an answer.
- The test app has a fake clock (`tests/common/`).
- First, in a commit of its own: CodeQL found 9 alerts `rust/cleartext-logging` (52 to 60, high) on `1590ab1f`, and a pull request with open alerts cannot be merged. All are assertion messages in tests: `tests/common/v1_requests.rs` lines 87 to 112 and `tests/v1_errors.rs` lines 181 and 182, whose text CodeQL follows back to a token. Make the messages from something that never touched a token (the name of the case, the method, the route's own path from the table), as the other test files do; do not dismiss the alerts and do not switch the query off. The same query runs over the tests of parts 4 to 9. `gh api "repos/shibbirweb/dbtablesketch/code-scanning/alerts?pr=1310&state=open"` lists what is left after the analysis.
- No test of parts 3 and 4 has a result yet, since each push cancelled the run before. So push the CodeQL fix at once, and then hold every other push until all jobs on that commit have ended and you have read them.
- `DS-02.1` (`discussions-writing.spec.ts:171`) failed on `0847c17e`: see in that run whether it fails again.
- Do not merge develop in yet: the adviser says when.
- Begin with the check runs of `4d0541a2`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api_tokens/` (`service.rs`, `daily_clean_up.rs` new), `crates/dbtablesketch-server/src/features/single_sign_on/` and a migration when the time is not stored, `crates/dbtablesketch-server/src/main.rs`, `crates/dbtablesketch-server/tests/api_tokens_ending.rs` (new).

1. **The rule** in one function, asked by the extractor after the token was found: expired, resting (403 `sign_in_again`) or good.
2. **`last_used_at`** behind the answer, at most every 5 minutes.
3. **The daily clean-up** of what expired 30 days ago.
4. **Tests** with the fake clock for each case of AP-01.6, the 30 days to the second, a changed password that ends nothing, and TM-08.8 turned on and off again.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/api_tokens_ending.rs` names AP-01.6 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A resting token's answer tells no more than that a sign-in is needed.
- Tick this part in README Status and rewrite README Handoff.
