// The examples of the prompts and of the website's file for agents (AL-01.3, AL-02.4): a small
// schema in SQL and as a patch, for each dialect. Tests open each one and hold the patches to the
// contract.
import type { ColumnType } from "../generated/ColumnType";
import type { Dialect } from "../generated/Dialect";
import type { Index } from "../generated/Index";
import type { NewColumn } from "../generated/NewColumn";
import type { Operation } from "../operations";

import type { PromptLinkKind } from "./link-rules";

/** The SQL that differs between the dialects: a key that counts up, what refers to it, a text. */
type SqlWords = { key: string; reference: string; text: string };

const mysqlWords: SqlWords = {
  key: "BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY",
  reference: "BIGINT UNSIGNED",
  text: "VARCHAR(255)",
};

const sqlWords: Record<Dialect, SqlWords> = {
  mysql: mysqlWords,
  mariadb: mysqlWords,
  postgresql: {
    key: "BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY",
    reference: "BIGINT",
    text: "VARCHAR(255)",
  },
  sqlite: { key: "INTEGER PRIMARY KEY AUTOINCREMENT", reference: "INTEGER", text: "TEXT" },
  sqlserver: {
    key: "BIGINT IDENTITY(1,1) PRIMARY KEY",
    reference: "BIGINT",
    text: "NVARCHAR(255)",
  },
};

function exampleSql(dialect: Dialect): string {
  const { key, reference, text } = sqlWords[dialect];
  return [
    `CREATE TABLE customers (id ${key}, email ${text} NOT NULL UNIQUE);`,
    `CREATE TABLE orders (id ${key}, customer_id ${reference} NOT NULL, FOREIGN KEY (customer_id) REFERENCES customers (id));`,
  ].join("\n");
}

/** A type of the dialect's catalog as a patch writes it. */
export const namedType = (name: string, ...params: number[]): ColumnType => ({
  name,
  params,
  array_dims: 0,
});

/** The types a patch prompt offers for each dialect, by their names in the app's catalog. */
export const commonTypes: Record<Dialect, string[]> = {
  mysql: ["bigint", "int", "decimal", "boolean", "varchar", "text", "date", "datetime", "json"],
  mariadb: ["bigint", "int", "decimal", "boolean", "varchar", "text", "date", "datetime", "json"],
  postgresql: [
    "bigint",
    "integer",
    "decimal",
    "boolean",
    "varchar",
    "text",
    "date",
    "timestamptz",
    "uuid",
    "jsonb",
  ],
  sqlite: ["integer", "real", "decimal", "boolean", "text", "blob", "date", "datetime"],
  sqlserver: [
    "bigint",
    "int",
    "decimal",
    "bit",
    "nvarchar",
    "varbinary",
    "date",
    "datetime2",
    "uniqueidentifier",
  ],
};

/** How a dialect's column takes one of a few values. */
export type ChoiceStyle = "named_enum" | "inline_enum" | "check";

export const choiceStyles: Record<Dialect, ChoiceStyle> = {
  mysql: "inline_enum",
  mariadb: "inline_enum",
  postgresql: "named_enum",
  sqlite: "check",
  sqlserver: "check",
};

const choiceColumns: Record<ChoiceStyle, (textType: ColumnType) => Partial<NewColumn>> = {
  named_enum: () => ({ type: { enum_id: "e1", array_dims: 0 } }),
  inline_enum: () => ({ type: { ...namedType("enum"), values: ["new", "paid"] } }),
  check: (textType) => ({
    type: textType,
    checks: [{ id: "k1", name: null, expression: "status IN ('new', 'paid')" }],
  }),
};

/** The example patch: every operation the patch prompt explains for the dialect. */
export function examplePatch(dialect: Dialect): { version: 1; ops: Operation[] } {
  const keyType = namedType(dialect === "sqlite" ? "integer" : "bigint");
  const textType =
    dialect === "sqlite"
      ? namedType("text")
      : namedType(dialect === "sqlserver" ? "nvarchar" : "varchar", 255);
  const choiceStyle = choiceStyles[dialect];
  const enumOperations: Operation[] =
    choiceStyle === "named_enum"
      ? [
          {
            op: "enum.add",
            enum: {
              id: "e1",
              name: "order_status",
              values: [
                { name: "new", comment: "" },
                { name: "paid", comment: "" },
              ],
            },
          },
        ]
      : [];
  return {
    version: 1,
    ops: [
      ...enumOperations,
      {
        op: "table.add",
        table: {
          id: "t1",
          name: "customers",
          columns: [
            { id: "c1", name: "id", type: keyType, primary_key: true, auto_increment: true },
            { id: "c2", name: "email", type: textType, unique: true },
          ],
        },
      },
      {
        op: "table.add",
        table: {
          id: "t2",
          name: "orders",
          columns: [
            { id: "c3", name: "id", type: keyType, primary_key: true, auto_increment: true },
            { id: "c4", name: "customer_id", type: keyType },
            {
              id: "c5",
              name: "status",
              ...choiceColumns[choiceStyle](textType),
              default: { kind: "string", value: "new" },
            },
          ],
        },
      },
      {
        op: "relationship.add",
        relationship: {
          id: "r1",
          kind: "many_to_one",
          from: { table_id: "t2", column_ids: ["c4"] },
          to: { table_id: "t1", column_ids: ["c1"] },
        },
      },
      {
        op: "note.add",
        note: { id: "n1", content: "An order belongs to one customer.", color: "yellow" },
      },
      {
        op: "group.add",
        group: { id: "g1", name: "Shop", color: "#3b82f6" },
        member_ids: ["t1", "t2", "n1"],
      },
    ],
  };
}

/**
 * A primary key of several columns as a patch writes it, in "indexes" of its table: two columns with
 * `primary_key` are two keys to the app, which is an error.
 */
export const exampleKeyOfSeveralColumns: Index = {
  id: "i1",
  name: null,
  kind: "primary",
  method: null,
  parts: [
    { column_id: "c1", order: "asc" },
    { column_id: "c2", order: "asc" },
  ],
  comment: "",
};

/** A table with that key, which a test opens as a link does. */
export function patchWithKeyOfSeveralColumns(dialect: Dialect): { version: 1; ops: Operation[] } {
  const type = namedType(dialect === "sqlite" ? "integer" : "bigint");
  return {
    version: 1,
    ops: [
      {
        op: "table.add",
        table: {
          id: "t1",
          name: "order_products",
          columns: [
            { id: "c1", name: "order_id", type },
            { id: "c2", name: "product_id", type },
          ],
          indexes: [exampleKeyOfSeveralColumns],
        },
      },
    ],
  };
}

/** The text of the example link of a kind, before it is encoded. */
export function exampleText(kind: PromptLinkKind, dialect: Dialect): string {
  return kind === "ddl" ? exampleSql(dialect) : JSON.stringify(examplePatch(dialect));
}

/** The example's tables in DBML, as PostgreSQL has them. */
export const exampleDbml = [
  "Table customers {",
  "  id bigint [pk, increment]",
  "  email varchar(255) [not null, unique]",
  "}",
  "",
  "Table orders {",
  "  id bigint [pk, increment]",
  "  customer_id bigint [not null, ref: > customers.id]",
  "}",
].join("\n");
