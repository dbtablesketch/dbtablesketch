// What MySQL and MariaDB refuse of a diagram that was switched from PostgreSQL (#1594). The Rust core
// gives the same bytes (fixtures/export/mysql-refused-cases.json), and CI's `sql` job runs both
// exports on their databases (./sql-on-databases.test.ts).
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { mysqlRefusedCases } from "./mysql-refused-cases";

async function exportedSql(dialect: "mysql" | "mariadb"): Promise<string> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(mysqlRefusedCases(dialect)) });
  const exported = await client.request("export", {
    format: "sql",
    scope: "all",
    options: { include_records: true },
  });
  client.close();
  return new TextDecoder().decode(exported.bytes);
}

describe.each([
  ["mysql", "MySQL"],
  ["mariadb", "MariaDB"],
] as const)("SQL export of refused cases for %s", (dialect, dialectName) => {
  test("EX-02.2 a foreign key names its columns in the order of the key it points to", async () => {
    const text = await exportedSql(dialect);
    expect(text).toContain(
      "CONSTRAINT `tasks_member_fkey` FOREIGN KEY (`project_id`, `person_id`) REFERENCES `members` (`project_id`, `person_id`);",
    );
    expect(text).toContain(
      "CONSTRAINT `tasks_address_fkey` FOREIGN KEY (`person_id`, `address_id`) REFERENCES `addresses` (`person_id`, `id`);",
    );
  });

  test("EX-02.2 a check that names the counting column is left out, with a line that says so", async () => {
    const text = await exportedSql(dialect);
    const reason = `names the AUTO_INCREMENT column id, which ${dialectName} refuses, so it is not written`;
    expect(text).toContain(
      [
        `-- The check (\`ID\` > 0) ${reason}`,
        `-- The check tasks_not_its_own_parent (parent_id <> id) ${reason}`,
        `-- The check (tasks.id < 1000000) ${reason}`,
        "CREATE TABLE `tasks` (",
      ].join("\n"),
    );
    expect(text.match(/CHECK \(.*?\)/g)).toEqual([
      "CHECK (parent_id > 0)",
      "CHECK (title <> 'id')",
    ]);
  });

  test("EX-02.2 a sample time with an offset is written in UTC, a text is kept", async () => {
    const text = await exportedSql(dialect);
    expect(text).toContain("'2026-02-04 16:00:00+00', '2026-02-04 16:00:00')");
    expect(text).toContain("'Second', '2025-12-31 20:00:00.5')");
  });
});
