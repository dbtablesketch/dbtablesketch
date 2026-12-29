import { afterAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { withoutSecrets } from "./release-upgrades";
import {
  addressOfDatabase,
  newestMigrationOf,
  secretsOfAddress,
  sqliteDatabase,
} from "./upgrade-databases";

const scratchFolder = mkdtempSync(join(tmpdir(), "upgrade-databases-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

describe("DR-08.1 the databases of an upgrade", () => {
  test("DR-08.1 each upgrade on PostgreSQL has a database of its own on the same server", () => {
    expect(
      addressOfDatabase("postgres://ada:pass%40word@localhost:5432/postgres", "upgrade_1"),
    ).toBe("postgres://ada:pass%40word@localhost:5432/upgrade_1");
  });

  test("DR-08.1 neither PostgreSQL's address nor its password is printed", () => {
    const address = "postgres://ada:pass%40word@localhost:5432/upgrade_1";
    expect(withoutSecrets(`${address}, pass%40word and pass@word`, secretsOfAddress(address))).toBe(
      "[secret], [secret] and [secret]",
    );
    expect(secretsOfAddress("postgres://localhost/shop")).toEqual(["postgres://localhost/shop"]);
  });

  test("DR-08.1 the newest migration is read from SQLite", async () => {
    const file = new Database(join(scratchFolder, "dbtablesketch.sqlite3"), { create: true });
    file.run("PRAGMA journal_mode = WAL");
    file.run("CREATE TABLE _sqlx_migrations (version BIGINT PRIMARY KEY)");
    file.run("INSERT INTO _sqlx_migrations (version) VALUES (9), (11), (10)");
    file.close();
    expect(await sqliteDatabase(scratchFolder).readNewestMigration()).toBe(11);
  });

  test("DR-08.1 PostgreSQL's text is read as a number, and an empty table is an error", () => {
    expect(newestMigrationOf([{ newest_migration: "23" }])).toBe(23);
    for (const rows of [[], [{ newest_migration: null }]]) {
      expect(() => newestMigrationOf(rows)).toThrow("does not name its newest migration");
    }
  });
});
