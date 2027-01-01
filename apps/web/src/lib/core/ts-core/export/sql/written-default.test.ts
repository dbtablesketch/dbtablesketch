// DR-08.7: defaults and types that a database takes only in its own form. The Rust core has the same
// cases (crates/dbtablesketch-core/src/export/sql/tests.rs), and CI's `sql` job runs them on the
// databases (../every-type-on-databases.test.ts).
import type { ColumnType, Default } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { columnOf, typeOf } from "../sqlite-hard-cases";
import { mariadbDialect } from "./mariadb-dialect";
import { mysqlDialect } from "./mysql-dialect";
import { postgresqlDialect } from "./postgresql-dialect";
import { writtenDefault } from "./sql-dialect";

const text: Default = { kind: "string", value: "it's new" };

describe("defaults of MySQL", () => {
  test.each<[string, ColumnType, string]>([
    ["varchar", typeOf("varchar", [255]), "'it''s new'"],
    ["varbinary", typeOf("varbinary", [255]), "'it''s new'"],
    ["text", typeOf("text"), "('it''s new')"],
    ["LONGTEXT", typeOf("LONGTEXT"), "('it''s new')"],
    ["long varchar", typeOf("long varchar"), "('it''s new')"],
    ["json", typeOf("json"), "('it''s new')"],
    ["mediumblob", typeOf("mediumblob"), "('it''s new')"],
    ["point", typeOf("point"), "('it''s new')"],
    ["varchar[]", { ...typeOf("varchar"), array_dims: 1 }, "('it''s new')"],
  ])("DR-08.7 a text on %s is in parentheses where MySQL needs them", (_name, type, written) => {
    expect(writtenDefault(text, type, mysqlDialect)).toBe(written);
    expect(writtenDefault(text, type, mariadbDialect)).toBe("'it''s new'");
  });

  test.each<[Default, string]>([
    [{ kind: "null" }, "NULL"],
    [{ kind: "number", value: 1 }, "(1)"],
    [{ kind: "expression", value: "uuid()" }, "(uuid())"],
    [{ kind: "expression", value: "now()" }, "(now())"],
  ])("DR-08.7 %o on a text column", (value, written) => {
    expect(writtenDefault(value, typeOf("text"), mysqlDialect)).toBe(written);
  });

  test.each<[string, ColumnType, string]>([
    ["CURRENT_TIMESTAMP(6)", typeOf("datetime", [6]), "CURRENT_TIMESTAMP(6)"],
    ["CURRENT_TIMESTAMP", typeOf("datetime", [3]), "CURRENT_TIMESTAMP(3)"],
    ["now(6)", typeOf("TIMESTAMP"), "now()"],
    ["now()", typeOf("datetime"), "now()"],
    ["localtime", typeOf("datetime"), "localtime"],
    ["CURRENT_TIMESTAMP", typeOf("date"), "(CURRENT_TIMESTAMP)"],
    ["CURRENT_DATE", typeOf("date"), "(CURRENT_DATE)"],
    ["current_time(6)", typeOf("time", [6]), "(current_time(6))"],
  ])(
    "DR-08.7 the default %s goes bare only in a moment of as many digits",
    (value, type, written) => {
      const expression: Default = { kind: "expression", value };
      expect(writtenDefault(expression, type, mysqlDialect)).toBe(written);
      expect(writtenDefault(expression, type, mariadbDialect)).toBe(written);
    },
  );

  test("DR-08.7 an array is a list of JSON", () => {
    const type = { ...typeOf("text"), array_dims: 1 };
    expect(writtenDefault({ kind: "string", value: "{a,b}" }, type, mysqlDialect)).toBe(
      `('["a", "b"]')`,
    );
  });
});

test("DR-08.7 PostgreSQL reads 1 and 0 as booleans only when they are written so", () => {
  const written = (value: number, typeName: string) =>
    writtenDefault({ kind: "number", value }, typeOf(typeName), postgresqlDialect);
  expect(written(1, "boolean")).toBe("TRUE");
  expect(written(0, "BOOL")).toBe("FALSE");
  expect(written(1, "integer")).toBe("1");
});

test("DR-08.7 PostgreSQL has double only as double precision", () => {
  const column = columnOf("roads.length", { ...typeOf("double"), array_dims: 1 });
  expect(
    postgresqlDialect.columnType(column, { namedEnum: undefined, enumTypeName: undefined }),
  ).toBe("double precision[]");
});
