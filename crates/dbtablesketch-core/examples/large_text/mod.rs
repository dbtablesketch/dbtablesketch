//! The DBML text that the examples measure with (CM-03.6 describes it).

use std::fmt::Write;

/// How many tables it has.
pub const TABLE_COUNT: usize = 2_000;

/// The text of [`TABLE_COUNT`] tables.
pub fn large_text() -> String {
    text_with_tables(TABLE_COUNT)
}

/// Tables of 11 columns with indexes and a note each, two relationships per table, groups and sticky
/// notes.
pub fn text_with_tables(table_count: usize) -> String {
    let mut text = String::from("Enum order_status {\n  pending\n  shipped [note: 'Sent']\n}\n\n");
    for table in 0..table_count {
        write!(
            text,
            "// Records of kind {table}
Table table_{table} [headercolor: #3b82f6] {{
  id bigint [pk, increment, not null]
  parent_id bigint [null]
  owner_id bigint [not null]
  name varchar(255) [not null]
  email varchar(255) [unique, not null]
  status order_status [not null, default: 'pending']
  total decimal(10, 2) [default: 0, check: `total >= 0`]
  is_active boolean [default: true]
  details text [null]
  created_at timestamp [not null, default: `now()`]
  updated_at timestamp [null]

  Indexes {{
    (owner_id, created_at) [unique]
    status [type: btree]
  }}

  Note: 'Records of kind {table}'
}}

"
        )
        .expect("a text in memory takes every write");
    }
    for table in 0..table_count {
        let (parent, owner) = (table / 2, (table * 7 + 1) % table_count);
        writeln!(
            text,
            "Ref: table_{table}.parent_id > table_{parent}.id [delete: cascade]\n\
             Ref table_{table}_owner: table_{table}.owner_id > table_{owner}.id"
        )
        .expect("a text in memory takes every write");
    }
    for group in 0..table_count / 20 {
        writeln!(text, "\nTableGroup group_{group} [color: #16a34a] {{").expect("a write");
        for table in group * 20..(group + 1) * 20 {
            writeln!(text, "  table_{table}").expect("a write");
        }
        writeln!(
            text,
            "}}\n\nNote note_{group} {{\n  'About group {group}'\n}}"
        )
        .expect("a write");
    }
    text
}
