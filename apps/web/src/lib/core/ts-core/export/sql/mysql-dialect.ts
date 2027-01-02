// MySQL SQL (EX-02.1; MariaDB builds on it, ./mariadb-dialect.ts): backtick names, inline keys and comments, `AUTO_INCREMENT`,
// `unsigned`, and named enums written as inline `enum(...)` values.
import type { Column, ColumnType, Default, Index, Table } from "@dbtablesketch/core-protocol";

import { findCatalogType } from "../../type-catalog";
import {
  indexedColumnOf,
  usualSqlRules,
  type SqlColumnContext,
  type SqlDialect,
} from "./sql-dialect";

/**
 * A string literal. NUL and Ctrl-Z are written as `\0` and `\Z`, as mysqldump writes them: the
 * mysql client refuses a raw NUL in a statement (EX-02.2).
 */
function quoteText(text: string): string {
  const escaped = text
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "''")
    .replaceAll("\0", "\\0")
    .replaceAll("\x1a", "\\Z");
  return `'${escaped}'`;
}

/**
 * Defaults MySQL takes without parentheses, all names of the current date and time; other expressions
 * need them, `CURRENT_DATE` and `CURRENT_TIME` too (MySQL 8.4, Data Type Default Values).
 */
const bareDefaultExpression = /^(current_timestamp|now|localtime|localtimestamp)(\(\d*\))?$/i;

/** The families of types that take a default only as an expression in parentheses, as the blobs do. */
const familiesWithoutPlainDefault = new Set(["text", "json", "spatial"]);

/**
 * The current time as a default: bare in a `datetime` or `timestamp`, with as many digits of a second
 * as the column has, and in parentheses elsewhere (Automatic Initialization and Updating).
 */
function currentTimeDefault(expression: string, type: ColumnType): string | null {
  const match = bareDefaultExpression.exec(expression);
  if (!match) {
    return null;
  }
  const isMoment =
    "name" in type && type.array_dims === 0 && /^(datetime|timestamp)$/i.test(type.name);
  if (!isMoment) {
    return `(${expression})`;
  }
  const columnDigits = Number("name" in type ? (type.params[0] ?? 0) : 0);
  const writtenDigits = Number(match[2]?.slice(1, -1) || 0);
  if (columnDigits === writtenDigits) {
    return expression;
  }
  return `${match[1]}(${columnDigits > 0 ? columnDigits : ""})`;
}

/** Why MySQL and MariaDB do not make an index, by the types of its columns. */
export function refusedByType(index: Index, table: Table): string | null {
  const familyOf = ({ type }: Column) =>
    "name" in type ? findCatalogType("mysql", type.name)?.family : undefined;
  const json = indexedColumnOf(
    index,
    table,
    (column) => column.type.array_dims > 0 || familyOf(column) === "json",
  );
  if (json) {
    return `is on the column ${json.name}, kept as JSON, which has no index of its own`;
  }
  const isSpatialIndex = index.method?.toLowerCase() === "spatial";
  const shape = indexedColumnOf(
    index,
    table,
    (column) => familyOf(column) === "spatial" && (!isSpatialIndex || column.nullable),
  );
  if (!shape) {
    return null;
  }
  return isSpatialIndex
    ? `is a spatial index on the column ${shape.name}, which may be null`
    : `is on the column ${shape.name}, a ${shape.typeName}, which only a spatial index takes`;
}

function typeParams(params: (number | string)[]): string {
  return params.length > 0 ? `(${params.join(", ")})` : "";
}

export const mysqlDialect: SqlDialect = {
  ...usualSqlRules,
  maximumNameLength: 64,
  dialects: ["mysql"],
  quoteName: (name) => `\`${name.replaceAll("`", "``")}\``,
  quoteText,
  columnType(column: Column, context: SqlColumnContext) {
    const type = column.type;
    let written: string;
    if ("enum_id" in type) {
      const values = context.namedEnum?.values.map((value) => quoteText(value.name)) ?? [];
      written = `enum(${values.join(", ")})`;
    } else if (type.values) {
      written = `${type.name}(${type.values.map(quoteText).join(", ")})`;
    } else {
      written = `${type.name}${typeParams(type.params)}`;
    }
    // MySQL has no array columns; an array is kept as JSON.
    if (type.array_dims > 0) {
      written = "json";
    }
    return column.unsigned ? `${written} UNSIGNED` : written;
  },
  autoIncrement: () => "AUTO_INCREMENT",
  defaultValue(value: Default) {
    switch (value.kind) {
      case "string":
        return quoteText(value.value);
      case "number":
        return String(value.value);
      case "boolean":
        return value.value ? "TRUE" : "FALSE";
      case "null":
        return "NULL";
      case "expression":
        return bareDefaultExpression.test(value.value) ? value.value : `(${value.value})`;
    }
  },
  expressionDefault: currentTimeDefault,
  keepsArraysAsJson: true,
  bytesValue: (digits) => (digits === "" ? "''" : `0x${digits}`),
  refusedIndexReason: refusedByType,
  takesPlainDefault(type) {
    // An array is kept as JSON.
    if (type.array_dims > 0) {
      return false;
    }
    const catalogType = "name" in type ? findCatalogType("mysql", type.name) : undefined;
    return !(
      catalogType &&
      (familiesWithoutPlainDefault.has(catalogType.family) || catalogType.name.endsWith("blob"))
    );
  },
  hasEnumTypes: false,
  namesPrimaryKeys: false,
  hasSchemas: false,
  commentsInline: true,
  inlineIndex(index, parts) {
    const name = index.name === null ? "" : ` \`${index.name.replaceAll("`", "``")}\``;
    const method = index.method?.toLowerCase();
    if (method === "fulltext" || method === "spatial") {
      return `${method.toUpperCase()} KEY${name} (${parts})`;
    }
    const using = method === "btree" || method === "hash" ? ` USING ${method.toUpperCase()}` : "";
    const comment = index.comment ? ` COMMENT ${quoteText(index.comment)}` : "";
    return `${index.kind === "unique" ? "UNIQUE KEY" : "KEY"}${name} (${parts})${using}${comment}`;
  },
  createIndex: () => "",
  writesIndexPrefixLength: true,
  takesOneUnnamedColumnCheck: false,
  expressionPart: (expression) => `(${expression})`,
  tableOptions: (table) => (table.comment ? ` COMMENT=${quoteText(table.comment)}` : ""),
  dropTables: (tableNames) =>
    [
      "SET FOREIGN_KEY_CHECKS = 0;",
      `DROP TABLE IF EXISTS ${tableNames.join(", ")};`,
      "SET FOREIGN_KEY_CHECKS = 1;",
    ].join("\n"),
  dropType: () => null,
  hasTransactionalDdl: false,
  foreignKeysInTable: false,
  keyInColumn: () => null,
  uniqueKeysInTable: false,
  valuesBecomeChecks: false,
  commentLines: false,
  indexNamesAreGlobal: false,
  foreignKeySwitch: null,
  createSchema: () => "",
  takesSetNullOnRequiredColumns: false,
  takesSetDefault: "never",
  takesChangedForeignKeysInChecks: false,
  // Error 3813
  columnChecksNameOthers: false,
  indexesStartOfText: true,
  countsOnlyInKeys: true,
  takesEnumsWithoutValues: false,
  createsTablesWithoutColumns: false,
  takesCountersInChecks: false,
  ordersForeignKeys: true,
  writesDatetimesInUtc: true,
};
