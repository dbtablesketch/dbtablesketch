// The diagram whose schema the exported SQL of another one makes on its database (DR-08.7): every
// difference the database makes by itself or the export says in a comment, and no other. Anything
// else a test finds is a fault of the exporter or the importer. What a person sees of these
// differences is in the docs (./way-round-losses.ts). For tests.
import type {
  Check,
  Column,
  ColumnType,
  Default,
  Diagram,
  Index,
  Table,
} from "@dbtablesketch/core-protocol";

import {
  asLaravelMakesIt,
  sqlserverCheck,
  type MigrationFramework,
} from "./laravel/as-laravel-makes-it";
import { laravelDialectFor } from "./laravel/laravel-column-types";
import { schemaOutline, type SchemaOutline } from "./laravel/schema-outline";
import { documentWithoutRefused } from "./refused-by-database";
import { arrayAsJson } from "./sql/sample-values";
import { isBooleanType } from "./sql/sql-dialect";
import { SqlWriter } from "./sql/write-sql";

/** The SQL export as it differs from Laravel's migrations; the names it leaves open come below. */
const sqlExport: MigrationFramework = { writesMomentDigits: false, namesSqliteForeignKeys: true };

/** PostgreSQL's counting types, which are a whole number with a counter once the table is made. */
const serialTypes: Record<string, string> = {
  smallserial: "smallint",
  serial: "integer",
  bigserial: "bigint",
};

function mapTables(diagram: Diagram, change: (table: Table) => Table): Diagram {
  return { ...diagram, schema: { ...diagram.schema, tables: diagram.schema.tables.map(change) } };
}

/** The column as the exporter writes its type. */
function writtenColumn(column: Column, diagram: Diagram): Column {
  const { sql, hasUnsigned } = laravelDialectFor(diagram.dialect)!;
  const { type } = column;
  const written = { ...column, unsigned: column.unsigned && hasUnsigned };
  if (sql.keepsArraysAsJson && type.array_dims > 0) {
    const json: ColumnType = { name: "json", params: [], array_dims: 0 };
    const value = column.default;
    return {
      ...written,
      type: json,
      default: value?.kind === "string" ? { ...value, value: arrayAsJson(value.value) } : value,
    };
  }
  if (hasUnsigned && isBooleanType(type)) {
    return { ...written, type: { name: "tinyint", params: [1], array_dims: 0 } };
  }
  const countedType =
    diagram.dialect === "postgresql" && "name" in type && type.array_dims === 0
      ? serialTypes[type.name.toLowerCase()]
      : undefined;
  return countedType === undefined
    ? written
    : { ...written, type: { ...type, name: countedType } as ColumnType, auto_increment: true };
}

export function asTheDatabaseKeepsIt(openDiagram: Diagram): Diagram {
  const diagram = mapTables(openDiagram, (table) => ({
    ...table,
    columns: table.columns.map((column) => writtenColumn(column, openDiagram)),
  }));
  const { sql } = laravelDialectFor(diagram.dialect)!;
  const document = documentWithoutRefused(diagram, sql);
  const writer = new SqlWriter(document, sql);
  const kept = asLaravelMakesIt(diagram, sqlExport);
  const ownRelationships = new Map(document.schema.relationships.map((one) => [one.id, one]));

  const keptIndex = (table: Table, index: Index): Index => {
    const ownTable = document.schema.tables.find(({ id }) => id === table.id)!;
    const ownIndex = ownTable.indexes.find(({ id }) => id === index.id);
    if (!ownIndex) {
      // The one MySQL makes for a foreign key: without a name it has that of the first column.
      const relationship = ownRelationships.get(index.id.replace(/-index$/, ""));
      const firstColumn = ownTable.columns.find(
        ({ id }) => id === relationship?.from.column_ids[0],
      );
      return { ...index, name: relationship?.name ?? firstColumn?.name ?? null };
    }
    const isNamedByDatabase =
      writer.isUniqueKeyInTable(ownIndex) &&
      !writer.isUniqueKeyWithNulls(ownTable, ownIndex) &&
      !(sql.describe && ownIndex.comment);
    return isNamedByDatabase ? { ...index, name: ownIndex.name } : index;
  };

  const renamed = mapTables(kept, (table) => ({
    ...table,
    indexes: table.indexes.map((index) => keptIndex(table, index)),
  }));
  return {
    ...renamed,
    schema: {
      ...renamed.schema,
      relationships: renamed.schema.relationships.map((relationship) => ({
        ...relationship,
        name: ownRelationships.get(relationship.id)?.name ?? null,
      })),
    },
  };
}

/** The names databases give a foreign key or a unique key that has none. */
const givenKeyName = /_ibfk_\d+$|_fkey\d*$|^\d+$|^(FK|UQ)__/;

/** The diagram without the names its database gave to keys that have none in the first diagram. */
export function withoutGivenNames(diagram: Diagram, firstDiagram: Diagram): Diagram {
  const { relationships, tables } = firstDiagram.schema;
  const ownNames = new Set(
    [...relationships, ...tables.flatMap(({ indexes }) => indexes)].map(({ name }) => name),
  );
  const withOwnName = <Key extends { name: string | null }>(key: Key): Key =>
    key.name !== null && givenKeyName.test(key.name) && !ownNames.has(key.name)
      ? { ...key, name: null }
      : key;
  const withOwnIndexes = mapTables(diagram, (table) => ({
    ...table,
    indexes: table.indexes.map(withOwnName),
  }));
  return {
    ...withOwnIndexes,
    schema: {
      ...withOwnIndexes.schema,
      relationships: diagram.schema.relationships.map(withOwnName),
    },
  };
}

/** SQL Server's types whose digits of a second are 7 when none are given. */
const sqlserverMoments = new Set(["time", "datetime2", "datetimeoffset"]);

/**
 * The other names MySQL and MariaDB have for the current time, which they print as one. MariaDB 12
 * prints `localtime` as `curtime()`, which is the same moment in a `datetime`.
 */
const mysqlNow = /^(now|current_timestamp|localtime|localtimestamp)(\(\))?$/i;
const mariadbNow = /^(now|current_timestamp|localtime|localtimestamp|curtime)(\(\))?$/i;

/** One way to write what a database prints in another: `BETWEEN`, `LIKE` and texts in `"`. */
function checkInOneSpelling(check: Check, { dialect }: Diagram): Check {
  const own = dialect === "sqlserver" ? sqlserverCheck(check) : check;
  const withTexts =
    dialect === "mysql" || dialect === "mariadb"
      ? own.expression.replace(/"([^"]*)"/g, "'$1'")
      : own.expression;
  return {
    ...own,
    expression: withTexts
      .replace(/([^\s(]+)\s+between\s+([^\s)]+)\s+and\s+([^\s)]+)/gi, "$1 >= $2 and $1 <= $3")
      .replace(/ ~~ /g, " like ")
      // MariaDB's name of `length`
      .replace(/\boctet_length\b/gi, "length"),
  };
}

function defaultInOneSpelling(
  { default: value, type }: Column,
  { dialect }: Diagram,
): Default | null {
  if (value?.kind === "expression" && /^\(*null\)*$/i.test(value.value)) {
    return null;
  }
  if (value?.kind === "expression") {
    const isDatetime = "name" in type && type.name.toLowerCase() === "datetime";
    const isNow =
      (dialect === "mysql" && mysqlNow.test(value.value)) ||
      (dialect === "mariadb" && (isDatetime ? mariadbNow : mysqlNow).test(value.value));
    return isNow ? { ...value, value: "current_timestamp" } : value;
  }
  // The databases add the seconds of a time, but for SQL Server, which keeps a default as written.
  return dialect !== "sqlserver" && value?.kind === "string" && /^\d\d:\d\d$/.test(value.value)
    ? { ...value, value: `${value.value}:00` }
    : value;
}

function typeInOneSpelling(type: ColumnType, { dialect }: Diagram): ColumnType {
  if (dialect === "mariadb" && "name" in type && type.name.toLowerCase() === "year") {
    return { ...type, params: [] };
  }
  if (
    dialect === "sqlserver" &&
    "name" in type &&
    /^(decimal|numeric)$/i.test(type.name) &&
    type.params.length === 1
  ) {
    return { ...type, params: [...type.params, 0] };
  }
  return dialect === "sqlserver" &&
    "name" in type &&
    type.params.length === 0 &&
    sqlserverMoments.has(type.name.toLowerCase())
    ? { ...type, params: [7] }
    : type;
}

/** The schema in the spelling both the first diagram and the one that came back are compared in. */
export function outlineInOneSpelling(diagram: Diagram): SchemaOutline {
  const respelled = mapTables(diagram, (table) => ({
    ...table,
    checks: table.checks.map((check) => checkInOneSpelling(check, diagram)),
    columns: table.columns.map((column) => ({
      ...column,
      type: typeInOneSpelling(column.type, diagram),
      default: defaultInOneSpelling(column, diagram),
      checks: column.checks.map((check) => checkInOneSpelling(check, diagram)),
    })),
  }));
  return schemaOutline(respelled);
}
