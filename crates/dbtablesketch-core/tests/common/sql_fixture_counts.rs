//! The SQL fixtures of CR-03.5 with their counts, for the core's test and for the server's, which makes
//! diagrams from the same files (AP-06.4).

use std::path::{Path, PathBuf};

/// What CR-03.5 counts in one import.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ImportCounts {
    pub tables: usize,
    pub columns: usize,
    pub relationships: usize,
    pub indexes: usize,
}

const fn counts(
    tables: usize,
    columns: usize,
    relationships: usize,
    indexes: usize,
) -> ImportCounts {
    ImportCounts {
        tables,
        columns,
        relationships,
        indexes,
    }
}

/// Each fixture (under `ts-core/import/sql/fixtures/`) with its counts.
pub const EXPECTED_COUNTS: [(&str, ImportCounts); 28] = [
    ("shop-mysql.sql", counts(3, 17, 2, 3)),
    ("shop-postgresql.sql", counts(3, 15, 2, 4)),
    ("hosted-dumps/planetscale.sql", counts(4, 18, 3, 3)),
    ("hosted-dumps/rds-mysql.sql", counts(3, 15, 2, 2)),
    ("hosted-dumps/neon.sql", counts(3, 14, 3, 3)),
    ("hosted-dumps/rds-postgresql.sql", counts(3, 14, 2, 3)),
    ("hosted-dumps/supabase.sql", counts(4, 19, 5, 3)),
    ("mariadb-dump/library.sql", counts(3, 19, 2, 2)),
    ("partitioned-tables/mysql.sql", counts(6, 16, 0, 4)),
    ("partitioned-tables/mariadb.sql", counts(6, 16, 0, 4)),
    ("sqlite-schema/library.sql", counts(5, 25, 4, 4)),
    ("real-dumps/sakila/mysql.sql", counts(16, 90, 22, 27)),
    ("real-dumps/chinook/mysql.sql", counts(11, 64, 11, 12)),
    ("real-dumps/mediawiki/mysql.sql", counts(66, 400, 0, 146)),
    ("real-dumps/pagila/postgresql.sql", counts(70, 476, 36, 140)),
    ("real-dumps/chinook/postgresql.sql", counts(11, 64, 11, 12)),
    (
        "real-dumps/adventureworks/postgresql.sql",
        counts(68, 456, 89, 23),
    ),
    (
        "sqlserver-scripts/adventureworks.sql",
        counts(71, 486, 90, 69),
    ),
    ("sqlserver-scripts/chinook.sql", counts(11, 64, 11, 12)),
    (
        "sqlserver-scripts/generate-scripts.sql",
        counts(3, 27, 2, 2),
    ),
    ("sqlserver-scripts/azure-sql.sql", counts(2, 10, 1, 1)),
    (
        "dump-commands/show-create-table-mysql.sql",
        counts(11, 66, 5, 10),
    ),
    ("quoted-types/postgresql.sql", counts(2, 18, 0, 0)),
    ("dump-commands/laravel-mysql.sql", counts(18, 149, 13, 29)),
    (
        "dump-commands/laravel-postgresql.sql",
        counts(22, 166, 7, 10),
    ),
    ("dump-commands/prisma-mysql.sql", counts(6, 28, 7, 5)),
    ("dump-commands/prisma-postgresql.sql", counts(6, 28, 7, 5)),
    (
        "dump-commands/rails-postgresql.sql",
        counts(19, 154, 12, 29),
    ),
];

/// The folder the fixtures' paths start from. Both crates stand beside each other in `crates/`.
pub fn sql_fixture_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../apps/web/src/lib/core/ts-core/import/sql/fixtures")
}
