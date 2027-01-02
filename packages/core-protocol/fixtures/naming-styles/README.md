# How names are written

One shop in three styles, a mix and an empty diagram (AI-04.1):
`<case>.counts.json` is what the core counts in `<case>.dbts.json` for the
assistant's review, each kind with its number and its first three examples.

- A lower-case word alone (`users`, `id`, `address2`) fits `snake_case` and
  `camelCase` alike, so it counts as `one_word` and as neither of the two. One
  word with a capital (`Users`, `Id`) is `PascalCase`.
- `other` is everything else: `ORDER_LINES`, `order id`, `_order_item_id`, and
  names in a script without capitals.
- A foreign key is named after its table when it is the table and `id` in any
  style: `user_id`, `userId` and `UserID` for `users`. `parent_id` and `userid`
  are not.
- `mixed` also has a column of two relationships, which counts once, a many to
  many relationship, whose columns are no foreign keys, and a name too long to
  be an example.

`crates/dbtablesketch-core/tests/naming_styles.rs` reads them.
