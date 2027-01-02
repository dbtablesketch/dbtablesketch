// What differs between the SQL dialects the exporter writes (EX-02): quoting, column types and
// counters, defaults, comments, where indexes go, dropping and transactions. A new dialect is a
// new entry in the registry (./sql-exporter.ts), written against this shape.
import type {
  Column,
  ColumnType,
  Default,
  Dialect,
  Enum,
  Index,
  Schema,
  Table,
} from "@dbtablesketch/core-protocol";

import { arrayAsJson } from "./sample-values";

export type SqlColumnContext = {
  /** The enum a column uses, when its type is a named enum. */
  namedEnum: Enum | undefined;
  /** The enum's name as it is written in SQL (with its schema). */
  enumTypeName: string | undefined;
};

export type SqlDialect = {
  dialects: readonly Dialect[];
  /** The longest name the dialect takes; longer generated index names are shortened (IX-05). */
  maximumNameLength: number;
  /** A name as an identifier, quoted where the dialect needs it. */
  quoteName: (name: string) => string;
  /** A string literal. */
  quoteText: (text: string) => string;
  /** The column's type with its params, arrays and attributes (`int unsigned`). */
  columnType: (column: Column, context: SqlColumnContext) => string;
  /** What follows the type for a counting column, or null when the type cannot count. */
  autoIncrement: (column: Column) => string | null;
  defaultValue: (value: Default) => string;
  /**
   * An expression as a default of the type, where that depends on the type (MySQL's current time), or
   * null for the one `defaultValue` writes.
   */
  expressionDefault: (expression: string, type: ColumnType) => string | null;
  /** Reads `1` and `0` as true and false in a boolean column (not PostgreSQL). */
  readsNumbersAsBooleans: boolean;
  /** Keeps an array as JSON (MySQL). */
  keepsArraysAsJson: boolean;
  /** Bytes by their hexadecimal digits. */
  bytesValue: (digits: string) => string;
  /** A text as the value of a column of bytes, where the text alone is refused (SQL Server), or null. */
  textAsBytes: ((quotedText: string) => string) | null;
  /** Reads an offset only with its minutes (SQL Server). */
  writesWholeOffsets: boolean;
  /** Whether a column of the type takes a default without parentheses (not MySQL's `text` and `json`). */
  takesPlainDefault: (type: ColumnType) => boolean;
  /** Writes named enums as types before the tables (PostgreSQL), or inline (MySQL). */
  hasEnumTypes: boolean;
  /** Keeps the name of a composite primary key (MySQL always calls it PRIMARY). */
  namesPrimaryKeys: boolean;
  /** Writes schemas as `CREATE SCHEMA` before the tables. */
  hasSchemas: boolean;
  /** Column comments inside the column definition (MySQL) or as `COMMENT ON` after the table. */
  commentsInline: boolean;
  /** An index inside `CREATE TABLE` (MySQL), or null when indexes are separate statements. */
  inlineIndex: ((index: Index, parts: string) => string) | null;
  /** A separate `CREATE INDEX` statement (PostgreSQL). */
  createIndex: (index: Index, tableName: string, parts: string) => string;
  /** Writes a column part's prefix length, `name(42)` (MySQL). */
  writesIndexPrefixLength: boolean;
  /** Takes a column's check only alone, unnamed and after the comment (MariaDB); others go in the table. */
  takesOneUnnamedColumnCheck: boolean;
  /** Takes one check in a column's definition, the check of its values too (SQL Server). */
  takesOneColumnCheck: boolean;
  /** Takes a check that names another column in a column's definition (not MySQL and SQL Server). */
  columnChecksNameOthers: boolean;
  /**
   * Why the dialect cannot have an index (on an expression in MariaDB), as what follows its name:
   * "is on an expression, which MariaDB does not index"; null when it can.
   */
  refusedIndexReason: (index: Index, table: Table) => string | null;
  /** An expression index part as written in the dialect. */
  expressionPart: (expression: string) => string;
  /** Options after the closing parenthesis of `CREATE TABLE`. */
  tableOptions: (table: Table) => string;
  /** Statements that drop the tables (already quoted names) so the script can run again. */
  dropTables: (tableNames: string[]) => string;
  /** A statement that drops a type (enum) the script creates, or null where there are none. */
  dropType: (typeName: string) => string | null;
  /** Whether DDL can run inside a transaction (PostgreSQL), offered as wrap_in_transaction. */
  hasTransactionalDdl: boolean;
  /** Foreign keys as lines of their table's `CREATE TABLE` (SQLite), or as `ALTER TABLE` at the end. */
  foreignKeysInTable: boolean;
  /**
   * What a column that is the whole primary key writes in place of its type, `NOT NULL`, counter,
   * default and key line (SQLite's `INTEGER PRIMARY KEY`), or null when it is written as any other.
   */
  keyInColumn: (column: Column) => string | null;
  /** A unique index on columns is a `UNIQUE (...)` line of its table (SQLite). */
  uniqueKeysInTable: boolean;
  /** The values of an enum column become a check on it (SQLite, which has no enums). */
  valuesBecomeChecks: boolean;
  /** Comments are `--` lines above what they describe (SQLite, which keeps no comments). */
  commentLines: boolean;
  /** Index names are unique in the whole database, tables included, so a taken one is numbered (SQLite). */
  indexNamesAreGlobal: boolean;
  /**
   * The lines around a script with sample rows or DROP statements that switch foreign keys off and
   * on, outside the transaction (SQLite), or null.
   */
  foreignKeySwitch: { off: string; on: string } | null;
  /** The lines that start and end a transaction. */
  transaction: { begin: string; commit: string };
  /**
   * For scripts that clients send in batches (SQL Server): the lines every script starts with, and
   * the line that ends a batch, which follows the DROP statements and the script; or null.
   */
  batches: { start: string; end: string } | null;
  /** Makes a schema, or, when `isRepeatable`, only one that is not there yet. */
  createSchema: (schema: Schema, isRepeatable: boolean) => string;
  /**
   * The statement for the comment of a table, or of the column, index or constraint in it, or null
   * where the script has `COMMENT ON` or keeps comments elsewhere.
   */
  describe: ((place: DescribedPlace, comment: string) => string) | null;
  /** Writes `NULL` as well as `NOT NULL`, and both after the counter (SQL Server). */
  writesNullAfterCounter: boolean;
  /**
   * A unique key takes one row with null (SQL Server) instead of any number, so a key over a column
   * that may be null is a unique index of the rows without nulls.
   */
  uniqueKeysTakeOneNull: boolean;
  /** Keeps the order of a primary key's columns, `DESC` (SQL Server). */
  ordersPrimaryKeys: boolean;
  /** Has the action `RESTRICT`; SQL Server has only `NO ACTION`, which does the same there. */
  hasRestrict: boolean;
  /** The lines around rows that bring values for the table's counter (SQL Server), or null. */
  counterSwitch: ((tableName: string) => { off: string; on: string }) | null;
  /** The most rows one `INSERT` takes (1,000 in SQL Server), or null. */
  maximumInsertRows: number | null;
  /** A foreign key may set null a column that is never null, which fails later (not in MySQL). */
  takesSetNullOnRequiredColumns: boolean;
  /**
   * Has the action `SET DEFAULT`: not in MySQL and MariaDB, and in SQL Server only where every column
   * may be null or has a default.
   */
  takesSetDefault: "always" | "with_defaults" | "never";
  /** A change may reach a table by several foreign keys, or come back to it (not in SQL Server). */
  takesSeveralCascadePaths: boolean;
  /** A check may name a column that a foreign key changes (not in MySQL and MariaDB). */
  takesChangedForeignKeysInChecks: boolean;
  /** Indexes a long text only by its first letters, so an index without a length gets one (MySQL). */
  indexesStartOfText: boolean;
  /** An enum may have no values yet (not in MySQL). */
  takesEnumsWithoutValues: boolean;
  /** Creates a table without columns (PostgreSQL); one that is refused is left out. */
  createsTablesWithoutColumns: boolean;
  /** A column counts only where a key starts with it (MySQL). */
  countsOnlyInKeys: boolean;
  /** Only one column of a table may count, and a second one is written without its counter. */
  countsOneColumn: boolean;
  /** A check may name a column that counts (not in MySQL and MariaDB). */
  takesCountersInChecks: boolean;
  /**
   * A foreign key over several columns names them in the order of the key it points to (MySQL and
   * MariaDB, whose index has to start with them in that order, and SQL Server).
   */
  ordersForeignKeys: boolean;
  /** A `datetime` keeps no offset, so a sample time with one is written in UTC without it (not PostgreSQL). */
  writesDatetimesInUtc: boolean;
};

/** A table, or one thing in it, that a comment describes. */
export type DescribedPlace = {
  /** Null for the dialect's default schema. */
  schemaName: string | null;
  tableName: string;
  part: { kind: "column" | "index" | "constraint"; name: string } | null;
};

/** What a dialect does unless it says otherwise. */
export const usualSqlRules = {
  refusedIndexReason: () => null,
  takesPlainDefault: () => true,
  expressionDefault: () => null,
  readsNumbersAsBooleans: true,
  keepsArraysAsJson: false,
  textAsBytes: null,
  writesWholeOffsets: false,
  transaction: { begin: "BEGIN;", commit: "COMMIT;" },
  batches: null,
  describe: null,
  writesNullAfterCounter: false,
  uniqueKeysTakeOneNull: false,
  ordersPrimaryKeys: false,
  hasRestrict: true,
  counterSwitch: null,
  maximumInsertRows: null,
  takesSetNullOnRequiredColumns: true,
  takesSetDefault: "always",
  takesSeveralCascadePaths: true,
  takesChangedForeignKeysInChecks: true,
  indexesStartOfText: false,
  countsOnlyInKeys: false,
  takesEnumsWithoutValues: true,
  createsTablesWithoutColumns: true,
  countsOneColumn: false,
  takesCountersInChecks: true,
  ordersForeignKeys: false,
  writesDatetimesInUtc: false,
  takesOneColumnCheck: false,
  columnChecksNameOthers: true,
} satisfies Partial<SqlDialect>;

/** A column's default as the dialect takes it for the column's type. */
export function writtenDefault(plainValue: Default, type: ColumnType, sql: SqlDialect): string {
  const value = fittedDefault(plainValue, type, sql);
  const fitted = value.kind === "expression" ? sql.expressionDefault(value.value, type) : null;
  if (fitted !== null) {
    return fitted;
  }
  const written = sql.defaultValue(value);
  const isPlain = value.kind === "null" || written.startsWith("(") || sql.takesPlainDefault(type);
  return isPlain ? written : `(${written})`;
}

/** Whether the type is a boolean by one of its names. */
export function isBooleanType(type: ColumnType): boolean {
  return "name" in type && type.array_dims === 0 && /^bool(ean)?$/i.test(type.name);
}

/** The value as the type holds it in this dialect. */
function fittedDefault(value: Default, type: ColumnType, sql: SqlDialect): Default {
  if (
    !sql.readsNumbersAsBooleans &&
    isBooleanType(type) &&
    value.kind === "number" &&
    (value.value === 0 || value.value === 1)
  ) {
    return { kind: "boolean", value: value.value === 1 };
  }
  if (sql.keepsArraysAsJson && type.array_dims > 0 && value.kind === "string") {
    return { kind: "string", value: arrayAsJson(value.value) };
  }
  return value;
}

/** The first column of the index whose type passes, with the name of the type. */
export function indexedColumnOf(
  index: Index,
  table: Table,
  passes: (column: Column) => boolean,
): { name: string; typeName: string } | null {
  for (const part of index.parts) {
    const column =
      "column_id" in part ? table.columns.find(({ id }) => id === part.column_id) : undefined;
    if (column && passes(column)) {
      const { type } = column;
      const typeName =
        type.array_dims > 0 ? "array" : "name" in type ? type.name.toLowerCase() : "enum";
      return { name: column.name, typeName };
    }
  }
  return null;
}

export function hasExpressionPart(index: Index): boolean {
  return index.parts.some((part) => "expression" in part);
}
