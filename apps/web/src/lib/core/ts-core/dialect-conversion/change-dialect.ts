// `dialect.change` (DB-14.1, DB-14.2): switches the diagram's dialect and converts what the
// other dialect writes differently, as the design preview's switch does (`setDialect`): every
// column type becomes the nearest type in the registry (unknown types are kept), known default
// functions are rewritten, and enums move between named enums, values on the column and a check of
// the values, where a default's cast to the enum goes too. A column also loses `unsigned` and auto
// increment where the dialect has no place for them (DB-10.8), and an identity column becomes an auto
// increment one or the other way (CO-07.6). Checks, indexed expressions and the expressions of sample
// rows are written the new dialect's way, and a long text in a key gets a length where the dialect asks
// for one (DR-08.7). Returns every column whose type had
// no exact match, that lost one of these or whose default still casts to its enum.
import type {
  Check,
  Column,
  ColumnType,
  ColumnWithoutExactMatch,
  Default,
  Diagram,
  Dialect,
  DialectChangeReport,
  Enum,
  Id,
  RecordValue,
  Table,
} from "@dbtablesketch/core-protocol";

import { columnTypeText } from "../column-type-text";
import { CoreFailure } from "../core-failure";
import {
  canBeIdentity,
  defaultIdentity,
  hasIdentityColumns,
  identityFields,
} from "../identity-columns";
import { withCountedValues } from "../export/counted-values";
import { primaryKeyColumnIds } from "../export/primary-key";
import { defaultWithoutEnum, enumTypeName } from "../operations/enum-casts";
import type { OperationContext } from "../operations/operation-context";
import { findCatalogType, takesAnyTypeName } from "../type-catalog";
import { sqliteAffinity } from "../type-catalog/sqlite-affinity";
import { convertExpression } from "./convert-expression";
import {
  type DialectConversion,
  dialectsWithNamedEnums,
  findDialectConversion,
} from "./dialect-conversions";
import { valuesCheckExpression } from "./values-check";

type ConvertedType = { type: ColumnType; isExact: boolean };

const sameParams = (first: (number | string)[], second: (number | string)[]) =>
  first.length === second.length &&
  first.every(
    (param, position) => String(param).toLowerCase() === String(second[position]).toLowerCase(),
  );

/** The type with its first parameter brought under the dialect's limit for it (`max`, 38 digits). */
function withinLimit(
  { name, params, isExact }: { name: string; params: (number | string)[]; isExact: boolean },
  typeLimits: DialectConversion["typeLimits"],
) {
  const limit = typeLimits?.[name];
  const [first, ...others] = params;
  if (!limit || !(Number(first) > limit.largest)) {
    return { name, params, isExact };
  }
  const { firstParam } = limit;
  const limitedParams =
    firstParam === undefined
      ? params
      : firstParam === "max"
        ? [firstParam]
        : [firstParam, ...others.map((param) => (Number(param) > firstParam ? firstParam : param))];
  return { name: limit.to, params: limitedParams, isExact: isExact && limit.isExact };
}

/**
 * The nearest type for a named type in the dialect switched to. Parameters are kept unless the
 * entry gives its own (`timestamp(6)` becomes `datetime(6)`); an integer type that takes none
 * drops them, since MySQL's display width means nothing elsewhere (`int(11)` is `integer`),
 * unless both dialects write it (`tinyint(1)` in MySQL and MariaDB).
 * A kept type is exact when the dialect knows it; array brackets need a type that takes them.
 * Where values become checks (SQLite, SQL Server), the conversion says which type an array and an
 * enum get, and no type holds values. A parameter over the new type's limit is brought under it.
 */
export function convertNamedType(
  type: Extract<ColumnType, { name: string }>,
  conversion: DialectConversion,
): ConvertedType {
  const typeName = type.name.trim().toLowerCase().replace(/\s+/g, " ");
  const { valuesBecomeChecks } = conversion;
  if (valuesBecomeChecks && (type.array_dims > 0 || typeName === "enum")) {
    const { name, params } =
      type.array_dims > 0 ? valuesBecomeChecks.arrays : valuesBecomeChecks.values;
    return { type: { name, params: [...params], array_dims: 0 }, isExact: false };
  }
  const mapping = conversion.types.find(
    (candidate) =>
      candidate.from === typeName &&
      (!candidate.fromParams || sameParams(candidate.fromParams, type.params)),
  );
  const standIn =
    mapping || findCatalogType(conversion.to, type.name)
      ? undefined
      : conversion.typesByAffinity?.[sqliteAffinity(type.name)];
  const name = mapping?.to ?? standIn?.name ?? type.name;
  const catalogType = findCatalogType(conversion.to, name);
  const isWidthOnly =
    !conversion.keepsDisplayWidths &&
    catalogType?.family === "integer" &&
    catalogType.params.length === 0;
  const params = isWidthOnly ? [] : (mapping?.toParams ?? standIn?.params ?? type.params);
  const holdsArrays = type.array_dims === 0 || catalogType?.supports.includes("array") === true;
  const isKnownName = catalogType !== undefined || takesAnyTypeName(conversion.to);
  const limited = withinLimit(
    { name, params, isExact: (mapping?.isExact ?? (isKnownName && !standIn)) && holdsArrays },
    conversion.typeLimits,
  );
  return {
    type: {
      name: limited.name,
      params: [...limited.params],
      array_dims: type.array_dims,
      ...(type.values && !valuesBecomeChecks ? { values: [...type.values] } : {}),
    },
    isExact: limited.isExact,
  };
}

/** A text that PostgreSQL casts to the type of its column, as `pg_dump` writes it: `'new'::text`. */
const castText = /^'((?:[^']|'')*)'::[a-z_][a-z0-9_ ]*(?:\(\d+(?:, *\d+)?\))?(?:\[\])*$/i;

/**
 * A default function written the other dialect's way (`now()`, `CURRENT_TIMESTAMP`), for a column
 * of the new type (SQL Server has another one for a time with an offset).
 */
export function convertDefault(
  value: Default | null,
  newType: ColumnType,
  conversion: DialectConversion,
): Default | null {
  if (value?.kind !== "expression") {
    return value;
  }
  const text = conversion.from === "postgresql" ? castText.exec(value.value.trim()) : null;
  if (text) {
    return { kind: "string", value: text[1]!.replaceAll("''", "'") };
  }
  const written = value.value.trim().toLowerCase();
  const functionsOfType =
    "name" in newType ? conversion.defaultFunctionsByType?.[newType.name] : undefined;
  const rewritten = functionsOfType?.[written] ?? conversion.defaultFunctions[written];
  return rewritten === undefined ? value : { kind: "expression", value: rewritten };
}

const hasIntegerAffinity = (type: ColumnType) =>
  "name" in type && sqliteAffinity(type.name) === "integer";

const integerType = (): ColumnType => ({ name: "integer", params: [], array_dims: 0 });

/** Whether the column alone is the table's primary key, by its flag or by the primary index. */
function isWholePrimaryKey(table: Table, column: Column): boolean {
  const flaggedColumns = table.columns.filter((candidate) => candidate.primary_key);
  if (flaggedColumns.length > 0) {
    return flaggedColumns.length === 1 && column.primary_key;
  }
  const parts = table.indexes.find((index) => index.kind === "primary")?.parts ?? [];
  const [firstPart] = parts;
  return (
    parts.length === 1 &&
    firstPart !== undefined &&
    "column_id" in firstPart &&
    firstPart.column_id === column.id
  );
}

/** The columns of a table's keys: the primary key, the unique ones and both ends of foreign keys. */
function keyColumnIdsOf(table: Table, { schema }: Diagram): ReadonlySet<Id> {
  return new Set([
    ...primaryKeyColumnIds(table),
    ...table.columns.filter(({ unique }) => unique).map(({ id }) => id),
    ...table.indexes
      .filter(({ kind }) => kind !== "index")
      .flatMap(({ parts }) =>
        parts.flatMap((part) => ("column_id" in part ? [part.column_id] : [])),
      ),
    ...schema.relationships
      .filter(({ kind }) => kind !== "many_to_many")
      .flatMap(({ from, to }) => [from, to])
      .filter(({ table_id }) => table_id === table.id)
      .flatMap(({ column_ids }) => column_ids),
  ]);
}

/** Whether the dialect counts in a column of this type; a type it does not know is left as it is. */
function canCountByItself(dialect: Dialect, type: ColumnType): boolean {
  return (
    "name" in type &&
    findCatalogType(dialect, type.name)?.supports.includes("auto_increment") !== false
  );
}

function isDefaultIdentity(identity: Column["identity"]): boolean {
  return (
    identity === null ||
    (identity.seed === defaultIdentity.seed && identity.increment === defaultIdentity.increment)
  );
}

class DialectChange {
  private readonly enumNames = new Map<Id, string>();
  private readonly enumsById = new Map<Id, Enum>();
  readonly columnsWithoutExactMatch: ColumnWithoutExactMatch[] = [];
  /** The columns of the table at hand that no longer count, with what they counted by. */
  private readonly lostCounters = new Map<Column, { seed: number; increment: number }>();
  /** The checks that the switch adds, which are in the new dialect already. */
  private readonly addedChecks = new Set<Check>();

  constructor(
    private readonly context: OperationContext,
    private readonly conversion: DialectConversion,
  ) {
    for (const namedEnum of context.document.schema.enums) {
      this.enumNames.set(namedEnum.id, namedEnum.name);
      this.enumsById.set(namedEnum.id, namedEnum);
    }
  }

  private get toNamedEnums(): boolean {
    return dialectsWithNamedEnums.includes(this.conversion.to);
  }

  private get fromNamedEnums(): boolean {
    return dialectsWithNamedEnums.includes(this.conversion.from);
  }

  /** `<table>_<column>`, numbered from `_2` while the name is taken, ignoring case (CO-09.5). */
  private uniqueEnumName(baseName: string): string {
    const takenNames = new Set(
      this.context.document.schema.enums.map((namedEnum) => namedEnum.name.toLowerCase()),
    );
    let name = baseName;
    for (let number = 2; takenNames.has(name.toLowerCase()); number += 1) {
      name = `${baseName}_${number}`;
    }
    return name;
  }

  /** A column's own values become a named enum of its own; `set` has no exact match. */
  private namedEnumFor(table: Table, column: Column, values: string[]): ColumnType {
    const { document, recorder, change, newId } = this.context;
    const namedEnum: Enum = {
      id: newId(),
      schema_id: table.schema_id,
      name: this.uniqueEnumName(`${table.name}_${column.name}`),
      values: values.map((value) => ({ name: value, comment: "" })),
      comment: "",
    };
    recorder.insertAt(document.schema.enums, document.schema.enums.length, namedEnum);
    this.enumNames.set(namedEnum.id, namedEnum.name);
    change.touch(namedEnum.id);
    return { enum_id: namedEnum.id, array_dims: column.type.array_dims };
  }

  private convertType(table: Table, column: Column): ConvertedType {
    const type = column.type;
    if ("enum_id" in type) {
      if (this.toNamedEnums) {
        return { type: structuredClone(type), isExact: true };
      }
      // The named enum's values are copied into the column, as MySQL writes them.
      const values = this.enumsById.get(type.enum_id)?.values.map((value) => value.name) ?? [];
      return convertNamedType(
        { name: "enum", params: [], array_dims: type.array_dims, values },
        this.conversion,
      );
    }
    if (type.values !== undefined && this.toNamedEnums && !this.fromNamedEnums) {
      const isEnum = type.name.trim().toLowerCase() === "enum";
      return { type: this.namedEnumFor(table, column, type.values), isExact: isEnum };
    }
    return convertNamedType(type, this.conversion);
  }

  /** The values an enum column chooses one of; none for a `set` or an array of enums. */
  private enumValues(type: ColumnType): string[] {
    if (type.array_dims > 0) {
      return [];
    }
    if ("enum_id" in type) {
      return this.enumsById.get(type.enum_id)?.values.map((value) => value.name) ?? [];
    }
    return type.name.trim().toLowerCase() === "enum" ? (type.values ?? []) : [];
  }

  /** The column's default without the cast to a named enum that becomes values. */
  private defaultWithoutItsEnum(column: Column): ReturnType<typeof defaultWithoutEnum> {
    const namedEnum =
      "enum_id" in column.type && !this.toNamedEnums
        ? this.enumsById.get(column.type.enum_id)
        : undefined;
    return namedEnum
      ? defaultWithoutEnum(
          column.default,
          enumTypeName(namedEnum, this.context.document.schema.schemas),
        )
      : { newDefault: column.default, keepsCast: false };
  }

  /** The values an enum column loses become one more check on it (DB-10.8, DB-15.9). */
  private addValuesCheck(
    table: Table,
    column: Column,
    values: string[],
    wordsNeedingQuotes: ReadonlySet<string>,
  ): void {
    const { recorder, change, newId } = this.context;
    const expression = valuesCheckExpression(column.name, values, wordsNeedingQuotes);
    const check: Check = { id: newId(), name: null, expression };
    this.addedChecks.add(check);
    recorder.insertAt(column.checks, column.checks.length, check);
    change.touch(check.id, column.id, table.id);
  }

  /** A long text or bytes in a key as the type with a length that the dialect takes there. */
  private asKeyType(converted: ConvertedType): ConvertedType {
    const { keyTypes, to } = this.conversion;
    const { type } = converted;
    if (!keyTypes || !("name" in type) || type.array_dims > 0 || type.values) {
      return converted;
    }
    const family = findCatalogType(to, type.name)?.family;
    const isLong =
      to === "sqlserver"
        ? String(type.params[0]).toLowerCase() === "max"
        : family === "text" || /blob$/i.test(type.name);
    if (!isLong || (family !== "text" && family !== "string" && family !== "binary")) {
      return converted;
    }
    const { name, params } = family === "binary" ? keyTypes.bytes : keyTypes.text;
    return { type: { name, params: [...params], array_dims: 0 }, isExact: false };
  }

  /** The checks, indexed expressions and sample rows of a table whose columns are converted. */
  convertExpressions(table: Table): void {
    const { recorder, change } = this.context;
    const { from, to } = this.conversion;
    for (const owner of [...table.columns, table]) {
      for (const check of owner.checks) {
        const expression = this.addedChecks.has(check)
          ? check.expression
          : convertExpression(check.expression, table, from, to);
        if (expression !== check.expression) {
          recorder.setField(check, "expression", expression);
          change.touch(check.id, owner.id, table.id);
        }
      }
    }
    for (const index of table.indexes) {
      const parts = index.parts.map((part) =>
        "expression" in part
          ? { ...part, expression: convertExpression(part.expression, table, from, to) }
          : part,
      );
      if (JSON.stringify(parts) !== JSON.stringify(index.parts)) {
        recorder.setField(index, "parts", parts);
        change.touch(index.id, table.id);
      }
    }
    this.convertRecords(table);
  }

  private convertRecords(table: Table): void {
    if (!table.records) {
      return;
    }
    const counters = [...this.lostCounters].filter(([column]) => table.columns.includes(column));
    const records = withCountedValues(table.records, counters);
    const { recorder, change } = this.context;
    const types = records.columns.map(
      (columnId) => table.columns.find(({ id }) => id === columnId)?.type,
    );
    const rows = records.rows.map((row) =>
      row.map((value, position): RecordValue => {
        const type = types[position];
        if (value === null || typeof value !== "object" || !type) {
          return value;
        }
        const converted = convertDefault(
          { kind: "expression", value: value.expression },
          type,
          this.conversion,
        );
        return converted?.kind === "expression"
          ? { expression: converted.value }
          : converted?.kind === "string"
            ? converted.value
            : value;
      }),
    );
    if (JSON.stringify(rows) !== JSON.stringify(table.records.rows)) {
      recorder.setField(table, "records", { columns: [...records.columns], rows });
      change.touch(table.id);
    }
  }

  convertColumn(table: Table, column: Column, isInKey: boolean): void {
    const { recorder, change } = this.context;
    const { countsOnlyIntegerPrimaryKey, dropsUnsigned, valuesBecomeChecks } = this.conversion;
    const oldTypeText = columnTypeText(column.type, this.enumNames);
    const checkedValues = valuesBecomeChecks ? this.enumValues(column.type) : [];
    const nearest = this.convertType(table, column);
    const converted = isInKey ? this.asKeyType(nearest) : nearest;
    const hadIdentities = hasIdentityColumns(this.conversion.from);
    const getsIdentities = hasIdentityColumns(this.conversion.to);
    const counts =
      column.auto_increment || ((hadIdentities || getsIdentities) && column.identity !== null);
    const isCountingKey =
      counts && isWholePrimaryKey(table, column) && hasIntegerAffinity(converted.type);
    const newType = countsOnlyIntegerPrimaryKey && isCountingKey ? integerType() : converted.type;
    const losesUnsigned = dropsUnsigned === true && column.unsigned;
    const canCount = countsOnlyIntegerPrimaryKey
      ? isCountingKey
      : getsIdentities
        ? canBeIdentity(newType)
        : !hadIdentities || canCountByItself(this.conversion.to, newType);
    const stopsCounting = counts && !canCount;
    if (stopsCounting) {
      this.lostCounters.set(column, column.identity ?? defaultIdentity);
    }
    const counted = getsIdentities
      ? identityFields(column, counts && canCount)
      : {
          auto_increment: counts && canCount,
          identity: hadIdentities ? null : column.identity,
        };
    // The seed and increment only SQL Server has (CO-07.6).
    const lostIdentity =
      hadIdentities && !isDefaultIdentity(column.identity) ? column.identity : null;
    const withoutEnum = this.defaultWithoutItsEnum(column);
    const newDefault = convertDefault(withoutEnum.newDefault, newType, this.conversion);
    if (JSON.stringify(newType) !== JSON.stringify(column.type)) {
      recorder.setField(column, "type", newType);
      change.touch(column.id, table.id);
    }
    if (losesUnsigned) {
      recorder.setField(column, "unsigned", false);
      change.touch(column.id, table.id);
    }
    if (counted.auto_increment !== column.auto_increment) {
      recorder.setField(column, "auto_increment", counted.auto_increment);
      change.touch(column.id, table.id);
    }
    if (counted.identity !== column.identity) {
      recorder.setField(column, "identity", counted.identity);
      change.touch(column.id, table.id);
    }
    if (newDefault !== column.default) {
      recorder.setField(column, "default", newDefault);
      change.touch(column.id, table.id);
    }
    if (valuesBecomeChecks && checkedValues.length > 0) {
      this.addValuesCheck(table, column, checkedValues, valuesBecomeChecks.wordsNeedingQuotes);
    }
    if (
      !converted.isExact ||
      losesUnsigned ||
      stopsCounting ||
      lostIdentity ||
      withoutEnum.keepsCast
    ) {
      const oldCounter = lostIdentity
        ? ` identity(${lostIdentity.seed},${lostIdentity.increment})`
        : stopsCounting
          ? " auto_increment"
          : "";
      const lostAttributes = `${losesUnsigned ? " unsigned" : ""}${oldCounter}`;
      const newCounter = lostIdentity && !stopsCounting ? " auto_increment" : "";
      // A default that still casts to the enum is one the new dialect does not read.
      const keptDefault =
        withoutEnum.keepsCast && newDefault?.kind === "expression"
          ? ` default ${newDefault.value}`
          : "";
      this.columnsWithoutExactMatch.push({
        table_id: table.id,
        column_id: column.id,
        table_name: table.name,
        column_name: column.name,
        old_type: `${oldTypeText}${lostAttributes}${keptDefault}`,
        new_type: `${columnTypeText(newType, this.enumNames)}${newCounter}${keptDefault}`,
      });
    }
  }

  /**
   * The diagram's default column type (CO-18.2) follows, so new columns fit the dialect. Where
   * only an `integer` key counts, a whole number type becomes `integer`, so a new id can count.
   */
  convertDefaultColumnType(): void {
    const { document, recorder } = this.context;
    const type = document.settings.default_column_type;
    if ("enum_id" in type) {
      return;
    }
    const nearestType = convertNamedType(type, this.conversion).type;
    const converted =
      this.conversion.countsOnlyIntegerPrimaryKey && hasIntegerAffinity(nearestType)
        ? integerType()
        : nearestType;
    if (JSON.stringify(converted) !== JSON.stringify(type)) {
      recorder.setField(document.settings, "default_column_type", converted);
    }
  }

  /** Named enums go when the dialect has none: every column using one now holds its values. */
  removeNamedEnums(): void {
    const { document, recorder, change } = this.context;
    if (this.toNamedEnums) {
      return;
    }
    for (let position = document.schema.enums.length - 1; position >= 0; position -= 1) {
      const removed = recorder.removeAt(document.schema.enums, position);
      change.touch(removed.id);
    }
  }
}

export function changeDialect(context: OperationContext, dialect: Dialect): DialectChangeReport {
  const { document, recorder, change } = context;
  const from = document.dialect;
  if (from === dialect) {
    return { from, to: dialect, columns_without_exact_match: [] };
  }
  const conversion = findDialectConversion(from, dialect);
  if (!conversion) {
    throw new CoreFailure(
      "unsupported",
      `This core cannot convert a diagram from ${from} to ${dialect} yet`,
      { from, to: dialect },
    );
  }
  const dialectChange = new DialectChange(context, conversion);
  for (const table of document.schema.tables) {
    const keyColumnIds = keyColumnIdsOf(table, document);
    for (const column of table.columns) {
      dialectChange.convertColumn(table, column, keyColumnIds.has(column.id));
    }
    dialectChange.convertExpressions(table);
  }
  dialectChange.convertDefaultColumnType();
  dialectChange.removeNamedEnums();
  recorder.setField(document, "dialect", dialect);
  change.touch(document.id);
  // A table shows its schema in some dialects only (DB-09.7).
  for (const table of document.schema.tables) {
    if (table.schema_id !== null) {
      change.touch(table.id);
    }
  }
  change.markSchemaChanged();
  return {
    from,
    to: dialect,
    columns_without_exact_match: dialectChange.columnsWithoutExactMatch,
  };
}
