// What a diagram may hold and its database refuses (EX-02.2, EX-03.5), which would stop the script or
// every migration after it: the export is written from a copy without it, and a comment at the table
// says what is different. The columns of a foreign key may only change places, which no comment says.
import type {
  Check,
  Column,
  ColumnType,
  Default,
  Diagram,
  Dialect,
  Enum,
  Id,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { defaultIdentity } from "../identity-columns";
import { namesColumn } from "../operations/check-expressions";
import { findCatalogType } from "../type-catalog";
import { CascadeTree } from "../validation/cascade-tree";
import { withCountedValues } from "./counted-values";
import { dialectDisplayNames } from "./dialect-display-names";
import { comparedWithNoValue, enumValuesOf, foreignPartOf } from "./foreign-expressions";
import { primaryKeyColumnIds, startsKey } from "./primary-key";
import type { SqlDialect } from "./sql/sql-dialect";

/** What stands for an enum without values: a text of any value, which may have a key and a default. */
const enumStandIn: ColumnType = { name: "varchar", params: [255], array_dims: 0 };

const actionFields = ["on_delete", "on_update"] as const;

type ActionField = (typeof actionFields)[number];

/** An action of a foreign key that the database refuses, and why, as what follows its name. */
type RefusedAction = { field: ActionField; reason: string };

/** Whether the column counts: SQL Server's by either field of an identity column (CO-07). */
function counts(column: Column, sql: SqlDialect): boolean {
  return column.auto_increment || (sql.countsOneColumn && column.identity !== null);
}

/** Why the database does not take the action on these columns, or null. */
function refusedActionReason(
  relationship: Relationship,
  field: ActionField,
  from: Table,
  dialect: Dialect,
  sql: SqlDialect,
): string | null {
  const database = dialectDisplayNames[dialect];
  const columns = from.columns.filter(({ id }) => relationship.from.column_ids.includes(id));
  const primaryKey = primaryKeyColumnIds(from);
  const isRequired = (column: Column) =>
    !column.nullable || counts(column, sql) || primaryKey.includes(column.id);
  if (relationship[field] === "set_null") {
    // Without it the row of the other table cannot be deleted, which is what the action comes to on
    // a column that is never null elsewhere.
    return !sql.takesSetNullOnRequiredColumns && columns.some(isRequired)
      ? `which ${database} refuses on a column that is never null`
      : null;
  }
  if (relationship[field] === "set_default") {
    if (sql.takesSetDefault === "never") {
      return `which ${database} does not have`;
    }
    return sql.takesSetDefault === "with_defaults" &&
      columns.some((column) => isRequired(column) && !column.default)
      ? `which ${database} refuses on a required column without a default`
      : null;
  }
  return null;
}

type RefusedActionsById = ReadonlyMap<Id, RefusedAction[]>;

/** The refused actions of every foreign key that has some, by the relationship. */
export function refusedActions({ schema, dialect }: Diagram, sql: SqlDialect): RefusedActionsById {
  const tablesById = new Map(schema.tables.map((table) => [table.id, table]));
  const positions = new Map(schema.tables.map(({ id }, position) => [id, position]));
  // The rule of the Issues panel (DB-15.8), here for each action alone, so the other one stays.
  const cascades = new CascadeTree(schema.tables.length);
  const refusedById = new Map<Id, RefusedAction[]>();
  for (const relationship of schema.relationships) {
    const from = tablesById.get(relationship.from.table_id);
    if (
      !from ||
      !tablesById.has(relationship.to.table_id) ||
      relationship.kind === "many_to_many"
    ) {
      continue;
    }
    const refused = actionFields.flatMap((field) => {
      const reason = refusedActionReason(relationship, field, from, dialect, sql);
      return reason === null ? [] : [{ field, reason }];
    });
    for (const field of sql.takesSeveralCascadePaths ? [] : actionFields) {
      const actions = { on_delete: null, on_update: null, [field]: relationship[field] };
      const isTaken = !refused.some((action) => action.field === field);
      const referenced = positions.get(relationship.to.table_id)!;
      if (isTaken && cascades.join(referenced, positions.get(from.id)!, actions)) {
        const reason = `since ${dialectDisplayNames[dialect]} lets a change reach ${from.name} in one way only`;
        refused.push({ field, reason });
      }
    }
    if (refused.length > 0) {
      refusedById.set(relationship.id, refused);
    }
  }
  return refusedById;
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

/** The counting columns the database does not let count, each with the reason. */
function refusedCounters(
  table: Table,
  dialect: Dialect,
  sql: SqlDialect,
): { column: Column; reason: string }[] {
  const database = dialectDisplayNames[dialect];
  const counting = table.columns.filter(
    (column) => counts(column, sql) && sql.autoIncrement(column) !== null,
  );
  const outsideKeys = sql.countsOnlyInKeys
    ? counting.filter((column) => !startsKey(table, column))
    : [];
  const others = counting.filter((column) => !outsideKeys.includes(column));
  const afterFirst = sql.countsOneColumn ? others.slice(1) : [];
  return counting.flatMap((column) => {
    if (outsideKeys.includes(column)) {
      return [{ column, reason: `${database} counts only in a column that a key starts with` }];
    }
    return afterFirst.includes(column)
      ? [{ column, reason: `${database} counts in only one column of a table` }]
      : [];
  });
}

/** What comments say of the counting columns that are refused, one text each. */
function refusedCounterTexts(table: Table, dialect: Dialect, sql: SqlDialect): string[] {
  return refusedCounters(table, dialect, sql).map(
    ({ column, reason }) => `The column ${column.name} does not count, since ${reason}`,
  );
}

/** The columns of a table that the actions of its foreign keys change, by what is left of them. */
function changedColumnIds(
  table: Table,
  document: Diagram,
  sql: SqlDialect,
  refusedById: RefusedActionsById,
): ReadonlySet<Id> {
  if (sql.takesChangedForeignKeysInChecks) {
    return new Set();
  }
  return new Set(
    document.schema.relationships
      .filter((relationship) => {
        const { id, kind, from, on_delete, on_update } = relationship;
        const isTaken = (field: ActionField) =>
          !refusedById.get(id)?.some((action) => action.field === field);
        // A deleted row changes no column.
        return (
          kind !== "many_to_many" &&
          from.table_id === table.id &&
          ((on_delete === "set_null" && isTaken("on_delete")) ||
            ((on_update === "cascade" || on_update === "set_null") && isTaken("on_update")))
        );
      })
      .flatMap(({ from }) => from.column_ids),
  );
}

type RefusedCheck = { check: Check; reason: string };

/** The checks of a table and its columns that the database refuses, each with the reason. */
function refusedChecks(
  table: Table,
  document: Diagram,
  sql: SqlDialect,
  refusedById: RefusedActionsById,
): RefusedCheck[] {
  const { dialect, schema } = document;
  const database = dialectDisplayNames[dialect];
  const checks = [...table.columns.flatMap(({ checks }) => checks), ...table.checks];
  if (checks.length === 0) {
    return [];
  }
  const names = (check: Check, column: Column) =>
    namesColumn(dialect, table.name, check.expression, column.name);
  const changedIds = changedColumnIds(table, document, sql, refusedById);
  const reasonOf = (check: Check): string | null => {
    const counter = sql.takesCountersInChecks
      ? undefined
      : table.columns.find((column) => counts(column, sql) && names(check, column));
    if (counter) {
      return `names the AUTO_INCREMENT column ${counter.name}, which ${database} refuses`;
    }
    const named = table.columns.find((column) => changedIds.has(column.id) && names(check, column));
    if (named) {
      return `names the column ${named.name}, which a foreign key changes, and ${database} refuses that`;
    }
    const foreignPart = foreignPartOf(dialect, check.expression);
    if (foreignPart !== null) {
      return `uses ${foreignPart}, which ${database} does not have`;
    }
    const compared = sql.hasEnumTypes
      ? comparedWithNoValue(dialect, table, check.expression, (column) =>
          enumValuesOf(column, schema.enums),
        )
      : null;
    return compared
      ? `compares the enum ${compared.column.name} with '${compared.text}', which is none of its values`
      : null;
  };
  return checks.flatMap((check) => {
    const reason = reasonOf(check);
    return reason === null ? [] : [{ check, reason }];
  });
}

/** What comments say of the checks that are refused, the columns' and then the table's own. */
function refusedCheckTexts(
  table: Table,
  document: Diagram,
  sql: SqlDialect,
  refusedById: RefusedActionsById,
): string[] {
  return refusedChecks(table, document, sql, refusedById).map(({ check, reason }) => {
    const name = check.name ? ` ${check.name}` : "";
    return `The check${name} (${check.expression}) ${reason}, so it is not written`;
  });
}

/** What of a default only another database has, or null. */
function foreignPartOfDefault(value: Default | null, dialect: Dialect): string | null {
  return value?.kind === "expression" ? foreignPartOf(dialect, value.value) : null;
}

/** What comments say of the defaults that are refused, one text each. */
function refusedDefaultTexts(table: Table, dialect: Dialect): string[] {
  return table.columns.flatMap(({ name, default: value }) => {
    const foreignPart = foreignPartOfDefault(value, dialect);
    return foreignPart !== null && value?.kind === "expression"
      ? [
          `The default of the column ${name} (${value.value}) uses ${foreignPart}, which ${dialectDisplayNames[dialect]} does not have, so it is not written`,
        ]
      : [];
  });
}

/** How many letters of a long text an index has where the diagram says none and the database asks. */
const indexedLetters = 255;

/** The long texts that a plain index names without a length, where the database needs one. */
function wholeTextsOf(index: Index, table: Table, dialect: Dialect, sql: SqlDialect): Column[] {
  if (
    !sql.indexesStartOfText ||
    index.kind !== "index" ||
    index.method?.toLowerCase() === "fulltext"
  ) {
    return [];
  }
  return index.parts.flatMap((part) => {
    const column =
      "column_id" in part && part.length === undefined
        ? table.columns.find(({ id }) => id === part.column_id)
        : undefined;
    if (!column || !("name" in column.type) || column.type.array_dims > 0) {
      return [];
    }
    const catalogType = findCatalogType(dialect, column.type.name);
    return catalogType?.family === "text" || catalogType?.name.endsWith("blob") ? [column] : [];
  });
}

/** What comments say of the indexes that hold only the start of a text, one text each. */
function shortenedIndexTexts(table: Table, dialect: Dialect, sql: SqlDialect): string[] {
  return table.indexes.flatMap((index) =>
    wholeTextsOf(index, table, dialect, sql).map(
      ({ name }) =>
        `The index ${index.name ?? `on ${name}`} has the first ${indexedLetters} letters of ${name}, since ${dialectDisplayNames[dialect]} indexes no whole text`,
    ),
  );
}

/** The index with a length for each of its long texts. */
function withTextLengths(index: Index, table: Table, dialect: Dialect, sql: SqlDialect): Index {
  const columnIds = wholeTextsOf(index, table, dialect, sql).map(({ id }) => id);
  return columnIds.length === 0
    ? index
    : {
        ...index,
        parts: index.parts.map((part) =>
          "column_id" in part && columnIds.includes(part.column_id) && part.length === undefined
            ? { ...part, length: indexedLetters }
            : part,
        ),
      };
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
  relationship: Relationship,
  { field, reason }: RefusedAction,
): string {
  const words = `${field === "on_delete" ? "ON DELETE" : "ON UPDATE"} ${(relationship[field] ?? "").replace("_", " ").toUpperCase()}`;
  return `${foreignKey} has no ${words}, ${reason}`;
}

/** What comments say of a table's columns, checks and indexes otherwise than the diagram. */
export function refusedPartTexts(
  table: Table,
  document: Diagram,
  sql: SqlDialect,
  refusedById = refusedActions(document, sql),
): string[] {
  const { dialect } = document;
  return [
    ...refusedCounterTexts(table, dialect, sql),
    ...refusedDefaultTexts(table, dialect),
    ...refusedCheckTexts(table, document, sql, refusedById),
    ...shortenedIndexTexts(table, dialect, sql),
  ];
}

/** Everything each table's SQL has otherwise than the diagram, one text each, by the table. */
export function refusedTextsByTable(document: Diagram, sql: SqlDialect): Map<Id, string[]> {
  const { schema, dialect } = document;
  const refusedById = refusedActions(document, sql);
  return new Map(
    schema.tables.map((table) => {
      if (isRefusedTable(table, sql)) {
        return [table.id, [refusedTableText(table, dialect)]];
      }
      const enumTexts = table.columns
        .filter((column) => isRefusedEnum(column, schema.enums, sql))
        .map((column) => refusedEnumText(column, dialect));
      const actionTexts = schema.relationships.flatMap((relationship) => {
        const to = schema.tables.find((candidate) => candidate.id === relationship.to.table_id);
        if (relationship.from.table_id !== table.id || !to) {
          return [];
        }
        const foreignKey = foreignKeyText(relationship, table, to);
        return (refusedById.get(relationship.id) ?? []).map((action) =>
          refusedActionText(foreignKey, relationship, action),
        );
      });
      return [
        table.id,
        [...enumTexts, ...refusedPartTexts(table, document, sql, refusedById), ...actionTexts],
      ];
    }),
  );
}

/** The diagram as its database takes it. */
export function documentWithoutRefused(document: Diagram, sql: SqlDialect): Diagram {
  const { enums } = document.schema;
  const { dialect } = document;
  const tablesById = new Map(document.schema.tables.map((table) => [table.id, table]));
  const refusedById = refusedActions(document, sql);
  const tables = document.schema.tables.map((table) => {
    const counters = refusedCounters(table, dialect, sql).map(({ column }) => column);
    const checks = refusedChecks(table, document, sql, refusedById).map(({ check }) => check);
    const isTaken = (check: Check) => !checks.includes(check);
    return {
      ...table,
      checks: table.checks.filter(isTaken),
      records:
        table.records &&
        withCountedValues(
          table.records,
          counters.map((column) => [column, column.identity ?? defaultIdentity]),
        ),
      indexes: table.indexes.map((index) => withTextLengths(index, table, dialect, sql)),
      columns: table.columns.map((column) => ({
        ...column,
        ...(isRefusedEnum(column, enums, sql) ? { type: enumStandIn } : {}),
        ...(foreignPartOfDefault(column.default, dialect) === null ? {} : { default: null }),
        auto_increment: counts(column, sql) && !counters.includes(column),
        checks: column.checks.filter(isTaken),
      })),
    };
  });
  const relationships = document.schema.relationships.map((relationship) => {
    const to = tablesById.get(relationship.to.table_id);
    const refused = refusedById.get(relationship.id) ?? [];
    return {
      ...relationship,
      ...Object.fromEntries(refused.map(({ field }) => [field, null])),
      ...(sql.ordersForeignKeys && to ? endsInKeyOrder(relationship, to) : null),
    };
  });
  return { ...document, schema: { ...document.schema, tables, relationships } };
}
