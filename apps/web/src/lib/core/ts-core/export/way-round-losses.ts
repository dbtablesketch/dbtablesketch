// What comes back otherwise when a diagram's SQL is run in its database and the database's own dump is
// imported (DR-08.7), with the words of docs/wiki/editor/import.md that say so. `asTheDatabaseKeepsIt`
// makes the same changes for the comparison. Any other difference is a bug. For tests.
import type { TestedDialect } from "./database-under-test";

export type WayRoundLoss = {
  /** The row of the table in the docs. */
  row: string;
  words: string;
};

const enumAsText: string = "An enum as text with a check.";

export const wayRoundLosses: Record<TestedDialect, readonly WayRoundLoss[]> = {
  postgresql: [
    { row: "PostgreSQL", words: "A `serial` column as an `integer` that counts." },
    { row: "PostgreSQL", words: "`BETWEEN` and `LIKE` in a check in other words" },
    { row: "PostgreSQL", words: "Indexes without their comments." },
  ],
  mysql: [
    { row: "MySQL, MariaDB", words: "An index for each foreign key that had none." },
    { row: "MySQL, MariaDB", words: "An array as `json`." },
    { row: "MySQL, MariaDB", words: "A `boolean` as `tinyint(1)`, which is the same." },
    { row: "MySQL, MariaDB", words: "Keys that had no name with one from the database." },
    { row: "MySQL", words: "A hash index as a plain one." },
  ],
  mariadb: [
    { row: "MySQL, MariaDB", words: "An index for each foreign key that had none." },
    { row: "MySQL, MariaDB", words: "An array as `json`." },
    { row: "MySQL, MariaDB", words: "A `boolean` as `tinyint(1)`, which is the same." },
    { row: "MySQL, MariaDB", words: "Keys that had no name with one from the database." },
    { row: "MariaDB", words: "`json` as `longtext` with a check." },
    { row: "MariaDB", words: "A foreign key with `RESTRICT` without an action" },
  ],
  sqlite: [
    { row: "SQLite", words: enumAsText },
    { row: "SQLite", words: "Tables, columns and indexes without their comments." },
  ],
  sqlserver: [
    { row: "SQL Server", words: enumAsText },
    { row: "SQL Server", words: "`RESTRICT` as no action" },
  ],
};

/** The cases whose dump has nothing that only one database writes, and what the docs say of them. */
export const casesWithoutSigns: readonly string[] = ["foreign_key_actions_sqlite"];
export const wordsOnMissingSigns = "Short SQL from SQLite can look like that of any database.";
