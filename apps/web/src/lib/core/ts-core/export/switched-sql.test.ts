// DR-08.7: what a switch leaves out or says otherwise, in the lines of the export that name it. That
// the SQL runs is checked on the databases (./sql-on-databases.test.ts).
import { expect, test } from "vitest";

import { openSwitchCase, switchCases, switchDialect } from "./every-switch-cases";

async function switchedSql(slug: string): Promise<string> {
  const switchCase = switchCases.find((candidate) => candidate.slug === slug)!;
  const client = await openSwitchCase(switchCase);
  await switchDialect(client, switchCase.to);
  const exported = await client.request("export", {
    format: "sql",
    scope: "all",
    options: { include_records: true },
  });
  client.close();
  return new TextDecoder().decode(exported.bytes);
}

test.each<[string, string[]]>([
  [
    "hard_cases_postgresql_to_mysql",
    [
      "-- The check label_pattern (label ~ '^[a-z]+$') uses ~, which MySQL does not have, so it is not written",
      "-- The foreign key visit_guest (guest_email) to guests (email) has no ON DELETE SET DEFAULT, which MySQL does not have",
      "-- The check (invited_by <> email) names the column invited_by, which a foreign key changes, and MySQL refuses that, so it is not written",
      "-- The index by_story has the first 255 letters of story, since MySQL indexes no whole text",
      "-- Index by_tags on visits is on the column tags, kept as JSON, which has no index of its own, so it is not written",
      "-- Index by_place on visits is on the column place, a point, which only a spatial index takes, so it is not written",
      "  `guest_email` varchar(255),",
      "  KEY `by_story` (`story`(255))",
    ],
  ],
  [
    "hard_cases_postgresql_to_mariadb",
    [
      "-- The check (invited_by <> email) names the column invited_by, which a foreign key changes, and MariaDB refuses that, so it is not written",
    ],
  ],
  [
    "hard_cases_2_mariadb_to_mysql",
    [
      // MySQL refuses it in the line of the column `is_open`, since it names `state` too.
      "  CHECK (`is_open` = 1 OR `state` = 'draft'),",
    ],
  ],
  [
    "template_booking_mysql_to_sqlserver",
    // A `datetime2` takes no offset.
    ["  (1, N'card', N'paid', 330, N'2026-05-07 08:40:00'),"],
  ],
  [
    "hard_cases_sqlserver_to_mysql",
    [
      "-- The column ticket does not count, since MySQL counts only in a column that a key starts with",
      "-- Index by_home on members is a spatial index on the column home, which may be null, so it is not written",
      "INSERT INTO `shelves` (`room`, `number`, `serial`) VALUES",
    ],
  ],
  [
    "hard_cases_mysql_to_sqlserver",
    [
      "-- The foreign key (editor_id) to authors (id) has no ON DELETE SET NULL, since SQL Server lets a change reach articles in one way only",
      "-- Index by_start on articles is on the column body, whose type SQL Server takes in no index, so it is not written",
      "  CONSTRAINT [title_filled] CHECK (len([title]) > 0 AND [title] <> 'it''s')",
    ],
  ],
  [
    "hard_cases_mysql_to_postgresql",
    [
      "-- The check state_filled (\"state\" <> '') compares the enum state with '', which is none of its values, so it is not written",
      "-- Index by_words on articles is a full-text index, which PostgreSQL makes on a tsvector, so it is not written",
      "CREATE INDEX by_spot ON places USING gist (spot);",
    ],
  ],
  [
    "hard_cases_mysql_to_sqlite",
    [
      "-- Index by_words on articles is a full-text index, which SQLite keeps in a virtual table of its own, so it is not written",
      "-- Index by_spot on places is a spatial index, which SQLite keeps in a virtual table of its own, so it is not written",
    ],
  ],
])("DR-08.7 %s says what is otherwise", async (slug, lines) => {
  expect((await switchedSql(slug)).split("\n")).toEqual(expect.arrayContaining(lines));
});
