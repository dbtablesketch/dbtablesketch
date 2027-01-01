// A diagram for each database with everything of its catalog (DR-08.7): a column of every type, by its
// name and by each other name, arrays and unsigned numbers where there are any, a counting key of
// every type that counts, every default the app offers or a switch writes, and every kind of index.
// CI's `sql` job runs the SQL of it (./every-type-on-databases.test.ts). A new type is in it by itself,
// and a new function without a case here fails ./every-type-cases.test.ts.
import type {
  CatalogType,
  Column,
  ColumnType,
  Default,
  Diagram,
  Index,
  Table,
} from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { typeCatalog } from "../type-catalog";
import type { TestedDialect } from "./database-under-test";
import { columnOf, indexOf, tableOf, typeOf } from "./sqlite-hard-cases";

export const everyDialect: readonly TestedDialect[] = [
  "postgresql",
  "mysql",
  "mariadb",
  "sqlite",
  "sqlserver",
];

/**
 * The types the databases of the `sql` job do not have, with the reason; docs/plans/engine-coverage.md
 * has the sources.
 */
export const typesLeftOut: Record<TestedDialect, Record<string, string>> = {
  postgresql: {
    geometry: "a type of the PostGIS extension, which PostgreSQL's own image does not have",
    geography: "a type of the PostGIS extension, which PostgreSQL's own image does not have",
  },
  mysql: { vector: "new in MySQL 9, and the job runs MySQL 8.4" },
  mariadb: {},
  sqlite: {},
  sqlserver: {
    json: "new in SQL Server 2025, and the job runs SQL Server 2022",
    vector: "new in SQL Server 2025, and the job runs SQL Server 2022",
  },
};

/** Names that are whole as they are: MariaDB reads `CHAR(1) BYTE`, never `CHAR BYTE(1)`. */
const namesWithoutParams = new Set(["char byte"]);

const enumValues = ["new", "paid"];

/** A default and the type of a column that takes it. */
export type DefaultCase = { expression: string; type: ColumnType };

const defaultCase = (
  expression: string,
  typeName: string,
  ...params: (number | string)[]
): DefaultCase => ({ expression, type: typeOf(typeName, params) });

const mysqlDefaultCases: readonly DefaultCase[] = [
  defaultCase("CURRENT_TIMESTAMP", "datetime"),
  defaultCase("CURRENT_TIMESTAMP(6)", "datetime", 6),
  defaultCase("now()", "timestamp"),
  defaultCase("CURRENT_DATE", "date"),
  defaultCase("curdate()", "date"),
  defaultCase("CURRENT_TIME", "time"),
  defaultCase("curtime()", "time"),
  defaultCase("localtime", "datetime"),
  defaultCase("localtimestamp", "datetime"),
  defaultCase("utc_timestamp()", "datetime"),
  defaultCase("uuid()", "char", 36),
];

/** Every function of a catalog and every default a switch to the dialect writes, called as SQL calls it. */
export const defaultCases: Record<TestedDialect, readonly DefaultCase[]> = {
  postgresql: [
    defaultCase("now()", "timestamptz"),
    defaultCase("CURRENT_TIMESTAMP", "timestamptz"),
    ...[1, 2, 3, 4, 5, 6].map((digits) =>
      defaultCase(`CURRENT_TIMESTAMP(${digits})`, "timestamptz", digits),
    ),
    defaultCase("CURRENT_DATE", "date"),
    // A switch gives a `time` column this one, which has an offset.
    defaultCase("CURRENT_TIME", "time"),
    defaultCase("localtime", "time"),
    defaultCase("localtimestamp", "timestamp"),
    defaultCase("clock_timestamp()", "timestamptz"),
    defaultCase("statement_timestamp()", "timestamptz"),
    defaultCase("transaction_timestamp()", "timestamptz"),
    defaultCase("timezone('utc', now())", "timestamp"),
    defaultCase("gen_random_uuid()", "uuid"),
    defaultCase("uuid_generate_v4()", "uuid"),
    defaultCase("uuid_generate_v1()", "uuid"),
    defaultCase("nextval('every_default_numbers')", "bigint"),
  ],
  mysql: mysqlDefaultCases,
  mariadb: [
    ...mysqlDefaultCases,
    defaultCase("uuid()", "uuid"),
    defaultCase("uuid_v4()", "uuid"),
    defaultCase("uuid_v7()", "uuid"),
  ],
  sqlite: [
    defaultCase("CURRENT_TIMESTAMP", "datetime"),
    defaultCase("CURRENT_DATE", "date"),
    defaultCase("CURRENT_TIME", "text"),
    defaultCase("datetime('now')", "datetime"),
    defaultCase("date('now')", "date"),
    defaultCase("time('now')", "text"),
    defaultCase("unixepoch()", "integer"),
    defaultCase("random()", "integer"),
    defaultCase("randomblob(16)", "blob"),
    defaultCase("hex(randomblob(16))", "text"),
    defaultCase("lower(hex(randomblob(16)))", "text"),
  ],
  sqlserver: [
    defaultCase("getdate()", "datetime"),
    defaultCase("getutcdate()", "datetime"),
    defaultCase("sysdatetime()", "datetime2"),
    defaultCase("sysutcdatetime()", "datetime2"),
    defaultCase("sysdatetimeoffset()", "datetimeoffset"),
    defaultCase("CURRENT_TIMESTAMP", "datetime"),
    defaultCase("newid()", "uniqueidentifier"),
    defaultCase("newsequentialid()", "uniqueidentifier"),
    defaultCase("suser_sname()", "nvarchar", 128),
    defaultCase("cast(sysdatetime() as date)", "date"),
    defaultCase("cast(sysdatetime() as time)", "time"),
  ],
};

/** SQL that runs before the export: what its defaults call and a diagram does not have. */
export const madeFirst: Partial<Record<TestedDialect, string>> = {
  postgresql: 'CREATE EXTENSION "uuid-ossp";\nCREATE SEQUENCE every_default_numbers;\n',
};

/** A text that each of these types reads as a value of its own. */
const textValuesByType: Record<string, string> = {
  char: "x",
  nchar: "x",
  date: "2026-01-02",
  time: "10:20:30",
  timetz: "10:20:30",
  year: "2026",
  interval: "1 day",
};

/** A plain value of the type, or null where a default is an expression or nothing. */
function plainDefaultOf({ name, family, supports }: CatalogType): Default | null {
  switch (family) {
    case "integer":
      // PostgreSQL's serials have the default that makes them count.
      return name.endsWith("serial") ? null : { kind: "number", value: 1 };
    case "decimal":
    case "float":
      return { kind: "number", value: 1.5 };
    case "boolean":
      return { kind: "boolean", value: true };
    case "string":
    case "text":
      return { kind: "string", value: textValuesByType[name] ?? "it's new" };
    case "date_time":
      return { kind: "string", value: textValuesByType[name] ?? "2026-01-02 10:20:30" };
    case "json":
      return { kind: "string", value: "{}" };
    case "uuid":
      return { kind: "string", value: "01234567-89ab-4def-8123-456789abcdef" };
    default:
      return supports.includes("values") ? { kind: "string", value: enumValues[0]! } : null;
  }
}

/** The types of the catalog that the database of the job has. */
export function testedTypes(dialect: TestedDialect): CatalogType[] {
  return typeCatalog(dialect).types.filter(({ name }) => !(name in typesLeftOut[dialect]));
}

const plainWord = (text: string) => text.replaceAll(/[^a-z0-9]+/gi, "_").replaceAll(/_$/g, "");

/** The type by one of its names, with the parameters a new column gets. */
function typeNamed(name: string, { params, supports }: CatalogType): ColumnType {
  const defaults = params.flatMap((param) => (param.default === null ? [] : [param.default]));
  return typeOf(
    name,
    namesWithoutParams.has(name) ? [] : defaults,
    supports.includes("values") ? enumValues : undefined,
  );
}

/** A column that may be null, so a row without values goes into its table. */
function nullableColumn(
  table: string,
  name: string,
  type: ColumnType,
  settings: Partial<Column> = {},
): Column {
  return columnOf(`${table}.${plainWord(name)}`, type, { nullable: true, ...settings });
}

function typeTables(types: CatalogType[]): Table[] {
  const columnsByTable: Record<string, Column[]> = {
    every_type: types.flatMap((type) => [
      nullableColumn("every_type", type.name, typeNamed(type.name, type)),
      // What a type takes beyond the parameters of a new column: `max`, and digits that are optional.
      ...type.params.flatMap((param) => [
        ...(param.words ?? []).map((word) =>
          nullableColumn("every_type", `${type.name} ${word}`, typeOf(type.name, [word])),
        ),
        ...(param.default === null
          ? [nullableColumn("every_type", `${type.name} 3`, typeOf(type.name, [3]))]
          : []),
      ]),
    ]),
    every_other_name: types.flatMap((type) =>
      type.aliases.map((alias) =>
        nullableColumn("every_other_name", alias, typeNamed(alias, type)),
      ),
    ),
    every_array: types
      .filter(({ supports }) => supports.includes("array"))
      .map((type) =>
        nullableColumn("every_array", type.name, { ...typeNamed(type.name, type), array_dims: 1 }),
      ),
    every_unsigned: types
      .filter(({ supports }) => supports.includes("unsigned"))
      .map((type) =>
        nullableColumn("every_unsigned", type.name, typeNamed(type.name, type), { unsigned: true }),
      ),
  };
  return Object.entries(columnsByTable)
    .filter(([, columns]) => columns.length > 0)
    .map(([name, columns]) => tableOf(name, { columns }));
}

/** A table for each type that counts, since most databases count in one column of a table only. */
function countingTables(types: CatalogType[]): Table[] {
  return types
    .filter(({ supports }) => supports.includes("auto_increment"))
    .map((type) => {
      const name = `counts_in_${plainWord(type.name)}`;
      // A decimal counts only without decimals.
      const columnType =
        type.family === "decimal" ? typeOf(type.name, [10, 0]) : typeNamed(type.name, type);
      return tableOf(name, {
        columns: [
          columnOf(`${name}.id`, columnType, { primary_key: true, auto_increment: true }),
          nullableColumn(name, "label", typeOf("char", [1])),
        ],
      });
    });
}

function defaultTables(dialect: TestedDialect, types: CatalogType[]): Table[] {
  const textType = typeOf("varchar", [255]);
  return [
    tableOf("every_default", {
      columns: defaultCases[dialect].map(({ expression, type }, position) =>
        nullableColumn("every_default", `${position + 1} ${expression}`, type, {
          default: { kind: "expression", value: expression },
        }),
      ),
    }),
    tableOf("every_plain_default", {
      columns: [
        nullableColumn("every_plain_default", "nothing", textType, { default: { kind: "null" } }),
        nullableColumn("every_plain_default", "no_letters", textType, {
          default: { kind: "string", value: "" },
        }),
        ...types.flatMap((type) => {
          const value = plainDefaultOf(type);
          return value
            ? [
                nullableColumn("every_plain_default", type.name, typeNamed(type.name, type), {
                  default: value,
                }),
              ]
            : [];
        }),
      ],
    }),
  ];
}

/** An index of a table's columns by their names, or of an expression in parentheses; `-` is descending. */
function indexOn(name: string, parts: string[], settings: Partial<Index> = {}): Index {
  return indexOf(name, {
    name,
    parts: parts.map((part) => {
      const order = part.startsWith("-") ? "desc" : "asc";
      const text = part.replace(/^-/, "");
      return text.startsWith("(")
        ? { expression: text.slice(1, -1), order }
        : { column_id: `every_index.${text}`, order };
    }),
    ...settings,
  });
}

/** The columns and the indexes that only some databases have. */
const ownIndexes: Record<TestedDialect, { columns: [string, ColumnType][]; indexes: Index[] }> = {
  postgresql: {
    columns: [
      ["tags", { ...typeOf("text"), array_dims: 1 }],
      ["body", typeOf("tsvector")],
      ["details", typeOf("jsonb")],
      ["place", typeOf("point")],
      ["days", typeOf("daterange")],
    ],
    indexes: [
      indexOn("by_hash", ["title"], { method: "hash" }),
      indexOn("by_tags", ["tags"], { method: "gin" }),
      indexOn("by_body", ["body"], { method: "gin" }),
      indexOn("by_details", ["details"], { method: "gin" }),
      indexOn("by_place", ["place"], { method: "gist" }),
      indexOn("by_days", ["days"], { method: "gist" }),
      indexOn("by_place_parts", ["place"], { method: "spgist" }),
      indexOn("by_block", ["amount"], { method: "brin" }),
    ],
  },
  mysql: { columns: [["place", typeOf("point")]], indexes: mysqlIndexes() },
  mariadb: { columns: [["place", typeOf("point")]], indexes: mysqlIndexes() },
  sqlite: { columns: [], indexes: [] },
  sqlserver: {
    columns: [["place", typeOf("geography")]],
    indexes: [indexOn("by_place", ["place"], { method: "spatial" })],
  },
};

function mysqlIndexes(): Index[] {
  return [
    indexOn("by_hash", ["amount"], { method: "hash" }),
    indexOn("by_words", ["title", "story"], { method: "fulltext" }),
    indexOn("by_place", ["place"], { method: "spatial" }),
    indexOf("by_start", {
      name: "by_start",
      parts: [{ column_id: "every_index.story", order: "asc", length: 20 }],
      comment: "The first letters only",
    }),
  ];
}

function indexTable(dialect: TestedDialect): Table {
  const { columns, indexes } = ownIndexes[dialect];
  return tableOf("every_index", {
    columns: [
      columnOf("every_index.id", typeOf(dialect === "sqlite" ? "integer" : "int"), {
        primary_key: true,
      }),
      columnOf("every_index.title", typeOf("varchar", [80])),
      columnOf("every_index.code", typeOf("varchar", [20]), { nullable: true, unique: true }),
      columnOf("every_index.amount", typeOf("int")),
      columnOf("every_index.story", typeOf("text")),
      // MySQL indexes the shapes only of a column that is never null.
      ...columns.map(([name, type]) => columnOf(`every_index.${name}`, type)),
    ],
    indexes: [
      indexOn("plain", ["title"]),
      indexOn("newest_first", ["-amount", "title"]),
      indexOn("by_tree", ["amount"], { method: dialect === "sqlite" ? null : "btree" }),
      indexOn("one_of_each", ["title", "amount"], { kind: "unique" }),
      indexOn("one_or_none", ["code", "amount"], { kind: "unique" }),
      // MariaDB and SQL Server have none, which the script says in a comment.
      indexOn("in_small_letters", ["(lower(title))"]),
      indexOn("one_in_small_letters", ["(lower(code))", "amount"], { kind: "unique" }),
      ...indexes,
    ],
  });
}

/** A diagram of these tables only. */
export function diagramOfTables(dialect: TestedDialect, tables: Table[]): Diagram {
  const diagram = blogDiagram();
  return {
    ...diagram,
    name: "Every type",
    dialect,
    schema: {
      schemas: [],
      enums: [],
      tables,
      relationships: [],
      groups: [],
      notes: [],
    },
    layout: {
      tables: Object.fromEntries(
        tables.map(({ id }, position) => [
          id,
          { x: position * 320, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
      groups: {},
      notes: {},
      relationships: {},
    },
  };
}

/** The tables of the diagram with everything of a catalog. */
export function everyTypeTables(dialect: TestedDialect): Table[] {
  const types = testedTypes(dialect);
  return [
    ...typeTables(types),
    ...countingTables(types),
    ...defaultTables(dialect, types),
    indexTable(dialect),
  ];
}

/** The tables whose every column may be left out of a new row. */
export const tablesTakingEmptyRows: readonly string[] = ["every_default", "every_plain_default"];

/** The statement that adds a row of defaults only. */
export function insertOfDefaults(dialect: TestedDialect, table: string): string {
  return dialect === "mysql" || dialect === "mariadb"
    ? `INSERT INTO ${table} () VALUES ();`
    : `INSERT INTO ${table} DEFAULT VALUES;`;
}
