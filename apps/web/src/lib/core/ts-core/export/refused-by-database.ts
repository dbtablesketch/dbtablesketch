// What a diagram may hold and its database refuses (EX-02.2, EX-03.5), which would stop the script or
// every migration after it: the export is written from a copy without it, and a comment at the table
// says what is different. The columns of a foreign key may only change places, which no comment says.
import type {
  Check,
  Column,
  ColumnType,
  Diagram,
  Dialect,
  Enum,
  Id,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { namesColumn } from "../operations/check-expressions";
import { dialectDisplayNames } from "./dialect-display-names";
import { primaryKeyColumnIds } from "./primary-key";
import type { SqlDialect } from "./sql/sql-dialect";

/** What stands for an enum without values: a text of any value, which may have a key and a default. */
const enumStandIn: ColumnType = { name: "varchar", params: [255], array_dims: 0 };

type RefusedAction = "on_delete" | "on_update";

/** Whether the column counts: SQL Server's by either field of an identity column (CO-07). */
function counts(column: Column, sql: SqlDialect): boolean {
  return column.auto_increment || (sql.countsOneColumn && column.identity !== null);
}

/**
 * The actions of a foreign key the database refuses: MySQL and SQL Server take no `SET NULL` on a
 * column that is never null. Without it the row of the other table cannot be deleted, which is what
 * the action comes to on such a column elsewhere.
 */
export function refusedActions(
  relationship: Relationship,
  from: Table,
  sql: SqlDialect,
): RefusedAction[] {
  if (sql.takesSetNullOnRequiredColumns) {
    return [];
  }
  const primaryKey = primaryKeyColumnIds(from);
  const isRequired = from.columns.some(
    (column) =>
      relationship.from.column_ids.includes(column.id) &&
      (!column.nullable || counts(column, sql) || primaryKey.includes(column.id)),
  );
  return isRequired
    ? (["on_delete", "on_update"] as const).filter((action) => relationship[action] === "set_null")
    : [];
}

/** Whether the column's type is an enum or a set without values that the database refuses. */
export function isRefusedEnum({ type }: Column, enums: readonly Enum[], sql: SqlDialect): boolean {
  if (sql.takesEnumsWithoutValues || type.array_dims > 0) {
    return false;
  }
  if ("enum_id" in type) {
    return !enums.find((namedEnum) => namedEnum.id === type.enum_id)?.values.length;
  }
  return /^(enum|set)$/i.test(type.name) && !type.values?.length;
}

/** The counting columns after the first, where the database counts in only one column of a table. */
function refusedCounters(table: Table, sql: SqlDialect): Column[] {
  return sql.countsOneColumn
    ? table.columns
        .filter((column) => counts(column, sql) && sql.autoIncrement(column) !== null)
        .slice(1)
    : [];
}

/** What comments say of the counting columns that are refused, one text each. */
export function refusedCounterTexts(table: Table, dialect: Dialect, sql: SqlDialect): string[] {
  return refusedCounters(table, sql).map(
    ({ name }) =>
      `The column ${name} does not count, since ${dialectDisplayNames[dialect]} counts in only one column of a table`,
  );
}

/** The counting column a check names, where the database refuses such a check. */
function refusedCounterOf(
  check: Check,
  table: Table,
  dialect: Dialect,
  sql: SqlDialect,
): Column | undefined {
  return sql.takesCountersInChecks
    ? undefined
    : table.columns.find(
        (column) =>
          counts(column, sql) && namesColumn(dialect, table.name, check.expression, column.name),
      );
}

/** What comments say of the checks that are refused, the columns' and then the table's own. */
export function refusedCheckTexts(table: Table, dialect: Dialect, sql: SqlDialect): string[] {
  return [...table.columns.flatMap(({ checks }) => checks), ...table.checks].flatMap((check) => {
    const counter = refusedCounterOf(check, table, dialect, sql);
    const name = check.name ? ` ${check.name}` : "";
    return counter
      ? [
          `The check${name} (${check.expression}) names the AUTO_INCREMENT column ${counter.name}, which ${dialectDisplayNames[dialect]} refuses, so it is not written`,
        ]
      : [];
  });
}

/**
 * The ends of a foreign key with their pairs in the order of the key it points to, which means the
 * same; null when they are in the order of a key already or no key has exactly these columns.
 */
function endsInKeyOrder(
  { from, to }: Relationship,
  toTable: Table,
): Pick<Relationship, "from" | "to"> | null {
  if (to.column_ids.length < 2 || from.column_ids.length !== to.column_ids.length) {
    return null;
  }
  const uniqueKeys = toTable.indexes
    .filter(({ kind }) => kind === "unique")
    .map(({ parts }) =>
      // An expression and the start of a column are nothing a foreign key can point to.
      parts.map((part): Id | null =>
        "column_id" in part && part.length === undefined ? part.column_id : null,
      ),
    );
  const keys = [primaryKeyColumnIds(toTable), ...uniqueKeys].filter(
    (key): key is Id[] =>
      key.length === to.column_ids.length &&
      to.column_ids.every((columnId) => key.includes(columnId)) &&
      key.every((columnId) => columnId !== null && to.column_ids.includes(columnId)),
  );
  const [firstKey] = keys;
  const isInOrder = (key: Id[]) =>
    key.every((columnId, position) => columnId === to.column_ids[position]);
  if (!firstKey || keys.some(isInOrder)) {
    return null;
  }
  return {
    from: {
      ...from,
      column_ids: firstKey.map((columnId) => from.column_ids[to.column_ids.indexOf(columnId)]!),
    },
    to: { ...to, column_ids: [...firstKey] },
  };
}

/** Whether the database refuses the whole table, since it has no columns. */
export function isRefusedTable(table: Table, sql: SqlDialect): boolean {
  return table.columns.length === 0 && !sql.createsTablesWithoutColumns;
}

/** What a comment says of a table that is refused. */
export function refusedTableText({ name }: Table, dialect: Dialect): string {
  return `The table ${name} has no columns, which ${dialectDisplayNames[dialect]} refuses, so it is not created`;
}

/** What a comment says of a column whose enum is refused. */
export function refusedEnumText({ name }: Column, dialect: Dialect): string {
  return `The column ${name} is an enum without values, which ${dialectDisplayNames[dialect]} refuses, so it is a varchar(255)`;
}

/** A foreign key as a comment names it. */
export function foreignKeyText(relationship: Relationship, from: Table, to: Table): string {
  const namesOf = (table: Table, columnIds: readonly string[]) =>
    columnIds
      .map((columnId) => table.columns.find((column) => column.id === columnId)?.name ?? columnId)
      .join(", ");
  const name = relationship.name ? ` ${relationship.name}` : "";
  return `The foreign key${name} (${namesOf(from, relationship.from.column_ids)}) to ${to.name} (${namesOf(to, relationship.to.column_ids)})`;
}

/** What a comment says of a foreign key's action that is refused. */
export function refusedActionText(
  foreignKey: string,
  action: RefusedAction,
  dialect: Dialect,
): string {
  return `${foreignKey} has no ${action === "on_delete" ? "ON DELETE" : "ON UPDATE"} SET NULL, which ${dialectDisplayNames[dialect]} refuses on a column that is never null`;
}

/** Everything the table's SQL has otherwise than the diagram, one text each. */
export function refusedTexts(
  table: Table,
  { schema, dialect }: Diagram,
  sql: SqlDialect,
): string[] {
  if (isRefusedTable(table, sql)) {
    return [refusedTableText(table, dialect)];
  }
  const enumTexts = table.columns
    .filter((column) => isRefusedEnum(column, schema.enums, sql))
    .map((column) => refusedEnumText(column, dialect));
  const actionTexts = schema.relationships.flatMap((relationship) => {
    const to = schema.tables.find((candidate) => candidate.id === relationship.to.table_id);
    if (relationship.from.table_id !== table.id || relationship.kind === "many_to_many" || !to) {
      return [];
    }
    return refusedActions(relationship, table, sql).map((action) =>
      refusedActionText(foreignKeyText(relationship, table, to), action, dialect),
    );
  });
  return [
    ...enumTexts,
    ...refusedCounterTexts(table, dialect, sql),
    ...refusedCheckTexts(table, dialect, sql),
    ...actionTexts,
  ];
}

/** The diagram as its database takes it. */
export function documentWithoutRefused(document: Diagram, sql: SqlDialect): Diagram {
  const { enums } = document.schema;
  const { dialect } = document;
  const tablesById = new Map(document.schema.tables.map((table) => [table.id, table]));
  const tables = document.schema.tables.map((table) => {
    const counters = refusedCounters(table, sql);
    const isTaken = (check: Check) => !refusedCounterOf(check, table, dialect, sql);
    return {
      ...table,
      checks: table.checks.filter(isTaken),
      columns: table.columns.map((column) => ({
        ...column,
        ...(isRefusedEnum(column, enums, sql) ? { type: enumStandIn } : {}),
        auto_increment: counts(column, sql) && !counters.includes(column),
        checks: column.checks.filter(isTaken),
      })),
    };
  });
  const relationships = document.schema.relationships.map((relationship) => {
    const from = tablesById.get(relationship.from.table_id);
    const to = tablesById.get(relationship.to.table_id);
    const refused = from ? refusedActions(relationship, from, sql) : [];
    return {
      ...relationship,
      ...Object.fromEntries(refused.map((action) => [action, null])),
      ...(sql.ordersForeignKeys && to ? endsInKeyOrder(relationship, to) : null),
    };
  });
  return { ...document, schema: { ...document.schema, tables, relationships } };
}
