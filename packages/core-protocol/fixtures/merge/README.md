# Merges of three documents

Cases for `merge.review` and `merge.apply` (PG-19, `docs/plans/09-core-interface.md`, Tools).
Every case begins with `base.dbts.json`, the blog of `document-diff/`, and
`<case>.json` says what each side did to it:

- `mine` and `other`: the steps that make the open diagram and the other file,
  each `["set", pointer, value]`, `["add", pointer, value]` (into a list) or
  `["remove", pointer]`, with JSON pointers and in this order
- `answer`: exactly what `merge.review` answers, or `refused`: the `reason` of
  its `merge_refused`
- `results`, for the cases of a broken rule: the steps from the base to the
  diagram that `merge.apply` gives with `mine` and with `other` for every conflict

`crates/dbtablesketch-core/tests/merge_review.rs` runs them all, and once more
with the sides swapped, which gives the same conflicts from the other side.
`tests/merge_rules.rs` applies the ones with `results`, and every pair of cases
with a delete or a broken rule with every choice.

`code/` has the texts of code mode for `tests/merge_code.rs`: `base.dbml`, what each
side wrote (`mine.dbml`, `other.dbml`), one that is `unfinished.dbml`, and the two
results: `mine-merged.dbml` is the text of mine with the changes of the other, and
`other-merged.dbml` the other's text with a column that was drawn here.

| Cases | What they cover |
| --- | --- |
| `<kind>-one-side` | Every field of an object of the kind, of the diagram and of its settings, changed in the other file alone: no question |
| `<kind>-both-sides` | The same fields changed on both sides: a conflict for each that has two new values |
| `<kind>-deleted` | An object changed here and deleted in the other file: one conflict with every change in `also` |
| `table-deleted-*` | A table that nobody changed, one with another color and place only, and one that got a new line |
| `records-*` | Sample data cell by cell, and as a whole with another number of rows |
| `added-on-both-sides`, `same-change`, `two-fields-of-a-column`, `looks-and-places` | What asks nothing |
| `rule-*` | Two changes that break a rule of the core together: something that names a deleted object, a second primary key, a relationship with uneven ends |
| `refused-*` | The four reasons why two files cannot be merged |
