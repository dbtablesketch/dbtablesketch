// The hard cases of PostgreSQL and of MySQL for a switch to another database (DR-08.7): what each has
// that the others write otherwise or do not have at all. Those of SQLite, MariaDB and SQL Server are
// in files of their own (./sqlite-hard-cases.ts and the like).
import type { Diagram, Relationship, Schema, Table } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { checkOf, columnOf, indexOf, relationshipOf, tableOf, typeOf } from "./sqlite-hard-cases";

const expression = (value: string) => ({ kind: "expression", value }) as const;
const text = (value: string) => ({ kind: "string", value }) as const;
const ascending = (columnId: string) => ({ column_id: columnId, order: "asc" }) as const;

function diagramOf(
  dialect: Diagram["dialect"],
  parts: {
    schemas?: Schema[];
    enums?: Diagram["schema"]["enums"];
    tables: Table[];
    relationships: Relationship[];
  },
): Diagram {
  const diagram = blogDiagram();
  const tables = structuredClone(parts.tables);
  return {
    ...diagram,
    name: "Hard cases",
    dialect,
    schema: {
      schemas: parts.schemas ?? [],
      enums: parts.enums ?? [],
      tables,
      relationships: parts.relationships,
      groups: [],
      notes: [],
    },
    layout: {
      tables: Object.fromEntries(
        tables.map(({ id }, position) => [
          id,
          { x: position * 360, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
      groups: {},
      notes: {},
      relationships: {},
    },
  };
}

const postgresqlVisits = tableOf("visits", {
  schema_id: "s-shop",
  comment: "Who came\nand when they've left",
  columns: [
    columnOf("visits.id", typeOf("bigint"), { primary_key: true, auto_increment: true }),
    columnOf("visits.token", typeOf("uuid"), {
      unique: true,
      default: expression("gen_random_uuid()"),
    }),
    columnOf("visits.guest_email", typeOf("text"), { nullable: true }),
    columnOf(
      "visits.state",
      { enum_id: "e-state", array_dims: 0 },
      { default: expression("'open'::shop.visit_state"), comment: "Where it's at" },
    ),
    columnOf("visits.past_states", { enum_id: "e-state", array_dims: 1 }, { nullable: true }),
    columnOf("visits.tags", { ...typeOf("text"), array_dims: 1 }, { default: text("{}") }),
    columnOf("visits.details", typeOf("jsonb"), { default: text('{"from": "web"}') }),
    columnOf("visits.is_open", typeOf("boolean"), { default: { kind: "boolean", value: true } }),
    columnOf("visits.picture", typeOf("bytea"), { nullable: true }),
    columnOf("visits.fee", typeOf("numeric"), {
      default: { kind: "number", value: 0.5 },
      checks: [checkOf("k-fee", "fee_low", '"fee" >= 0')],
    }),
    columnOf("visits.from_address", typeOf("inet"), { nullable: true }),
    columnOf("visits.price", typeOf("money"), { nullable: true }),
    columnOf("visits.length", typeOf("interval"), { nullable: true }),
    columnOf("visits.words", typeOf("tsvector"), { nullable: true }),
    columnOf("visits.place", typeOf("point"), { nullable: true }),
    columnOf("visits.came_at", typeOf("timestamptz", [3]), { default: expression("now()") }),
    columnOf("visits.noted_at", typeOf("timestamp"), {
      default: expression("timezone('utc', now())"),
    }),
    columnOf("visits.seen_at", typeOf("timestamptz"), {
      default: expression("clock_timestamp()"),
    }),
    columnOf("visits.day", typeOf("date"), { default: expression("now()") }),
    columnOf("visits.due_day", typeOf("date"), { default: expression("CURRENT_DATE") }),
    columnOf("visits.hour", typeOf("time"), { default: expression("localtime") }),
    columnOf("visits.label", typeOf("varchar", [40]), {
      default: expression("'new'::character varying"),
    }),
    columnOf("visits.desk_floor", typeOf("integer"), { nullable: true }),
    columnOf("visits.desk_number", typeOf("integer"), { nullable: true }),
  ],
  indexes: [
    indexOf("i-tags", { name: "by_tags", method: "gin", parts: [ascending("visits.tags")] }),
    indexOf("i-details", {
      name: "by_details",
      method: "gin",
      parts: [ascending("visits.details")],
    }),
    indexOf("i-words", { name: "by_words", method: "gin", parts: [ascending("visits.words")] }),
    indexOf("i-place", { name: "by_place", method: "gist", parts: [ascending("visits.place")] }),
    indexOf("i-came", { name: "by_came", method: "brin", parts: [ascending("visits.came_at")] }),
    indexOf("i-label", { name: "by_label", method: "hash", parts: [ascending("visits.label")] }),
    indexOf("i-small", {
      name: "by_small_label",
      parts: [{ expression: 'lower("label")', order: "asc" }],
    }),
  ],
  checks: [
    checkOf("k-open", "fee_when_open", '"is_open" OR "fee" > 0'),
    checkOf("k-open-too", null, "is_open = false OR fee < 1000"),
    checkOf("k-label", null, "length(label) > 0"),
    // On a column of a foreign key that deletes rows and changes none.
    checkOf("k-desk", "desk_floor_known", "desk_floor > 0"),
    checkOf("k-pattern", "label_pattern", "label ~ '^[a-z]+$'"),
  ],
  records: {
    columns: [
      "visits.id",
      "visits.guest_email",
      "visits.past_states",
      "visits.tags",
      "visits.is_open",
      "visits.picture",
      "visits.came_at",
      "visits.seen_at",
      "visits.desk_floor",
      "visits.desk_number",
    ],
    rows: [
      [
        1,
        "raihan@example.com",
        "{open}",
        '{new,"it\'s, late"}',
        true,
        "\\x00ff",
        "2026-02-03 10:15:00+00",
        { expression: "now()" },
        1,
        2,
      ],
      [2, null, null, "{}", false, null, "2026-02-03 10:15:00.25+05:30", "2026-02-03", null, null],
    ],
  },
});

const postgresqlGuests = tableOf("guests", {
  columns: [
    // A text as a key, which MySQL and SQL Server take only with a length.
    columnOf("guests.email", typeOf("text"), { primary_key: true }),
    columnOf("guests.order", typeOf("serial")),
    columnOf("guests.nickname", typeOf("text"), { nullable: true, unique: true }),
    columnOf("guests.story", typeOf("text"), { default: text("it's new") }),
    columnOf("guests.invited_by", typeOf("text"), { nullable: true }),
  ],
  indexes: [indexOf("i-story", { name: "by_story", parts: [ascending("guests.story")] })],
  checks: [checkOf("k-order", null, '"order" > 0'), checkOf("k-self", null, "invited_by <> email")],
  records: {
    columns: ["guests.email", "guests.order", "guests.story"],
    rows: [["raihan@example.com", 1, "Came by train"]],
  },
});

const postgresqlDesks = tableOf("desks", {
  schema_id: "s-shop",
  columns: [
    columnOf("desks.floor", typeOf("integer"), { primary_key: true }),
    columnOf("desks.number", typeOf("integer"), { primary_key: true }),
  ],
  records: { columns: ["desks.floor", "desks.number"], rows: [[1, 2]] },
});

/** Everything PostgreSQL has of its own, with rows whose foreign keys all hold. */
export function postgresqlHardCases(): Diagram {
  return diagramOf("postgresql", {
    schemas: [{ id: "s-shop", name: "shop", comment: "" }],
    enums: [
      {
        id: "e-state",
        schema_id: "s-shop",
        name: "visit_state",
        values: [
          { name: "open", comment: "" },
          { name: "it's over", comment: "" },
        ],
        comment: "",
      },
    ],
    tables: [postgresqlVisits, postgresqlGuests, postgresqlDesks],
    relationships: [
      relationshipOf("r-guest", ["visits.guest_email"], ["guests.email"], {
        name: "visit_guest",
        on_delete: "set_default",
        on_update: "cascade",
      }),
      relationshipOf("r-invited", ["guests.invited_by"], ["guests.email"], {
        on_delete: "set_null",
        on_update: "cascade",
      }),
      // The pairs in another order than the key's.
      relationshipOf(
        "r-desk",
        ["visits.desk_number", "visits.desk_floor"],
        ["desks.number", "desks.floor"],
        { on_delete: "cascade" },
      ),
    ],
  });
}

const mysqlArticles = tableOf("articles", {
  comment: "What's written",
  columns: [
    columnOf("articles.id", typeOf("int"), {
      primary_key: true,
      auto_increment: true,
      unsigned: true,
    }),
    columnOf("articles.author_id", typeOf("int"), { nullable: true, unsigned: true }),
    columnOf("articles.editor_id", typeOf("int"), { nullable: true, unsigned: true }),
    columnOf("articles.token", typeOf("char", [36]), { default: expression("uuid()") }),
    columnOf("articles.title", typeOf("varchar", [200])),
    columnOf("articles.body", typeOf("longtext")),
    columnOf("articles.state", typeOf("enum", [], ["draft", "it's out"]), {
      default: text("draft"),
      checks: [checkOf("k-state", "state_filled", "`state` <> ''")],
    }),
    columnOf("articles.genres", typeOf("set", [], ["novel", "poetry"]), { nullable: true }),
    columnOf("articles.is_open", typeOf("tinyint", [1]), {
      default: { kind: "number", value: 1 },
      checks: [checkOf("k-open", null, "`is_open` = 1 OR `state` = 'draft'")],
    }),
    columnOf("articles.details", typeOf("json"), { default: text("{}") }),
    columnOf("articles.picture", typeOf("varbinary", [200]), { nullable: true }),
    columnOf("articles.fingerprint", typeOf("binary", [2]), { nullable: true }),
    columnOf("articles.printed_in", typeOf("year"), { nullable: true }),
    columnOf("articles.price", typeOf("decimal", [8, 2]), {
      unsigned: true,
      default: { kind: "number", value: 0 },
    }),
    columnOf("articles.came_at", typeOf("datetime", [6]), {
      default: expression("CURRENT_TIMESTAMP(6)"),
    }),
    columnOf("articles.seen_at", typeOf("datetime"), { default: expression("now()") }),
    columnOf("articles.noted_at", typeOf("datetime"), { default: expression("utc_timestamp()") }),
    columnOf("articles.sent_at", typeOf("datetime"), { default: expression("localtime") }),
    columnOf("articles.day", typeOf("date"), { default: expression("curdate()") }),
    columnOf("articles.hour", typeOf("time"), { default: expression("curtime()") }),
  ],
  indexes: [
    indexOf("i-words", {
      name: "by_words",
      method: "fulltext",
      parts: [ascending("articles.title"), ascending("articles.body")],
    }),
    indexOf("i-start", {
      name: "by_start",
      parts: [{ column_id: "articles.body", order: "asc", length: 20 }],
      comment: "The first letters only",
    }),
    indexOf("i-hash", { name: "by_hash", method: "hash", parts: [ascending("articles.token")] }),
  ],
  checks: [checkOf("k-title", "title_filled", 'char_length(`title`) > 0 AND `title` <> "it\'s"')],
  records: {
    columns: [
      "articles.id",
      "articles.author_id",
      "articles.title",
      "articles.body",
      "articles.is_open",
      "articles.picture",
      "articles.fingerprint",
      "articles.came_at",
    ],
    rows: [
      [
        1,
        1,
        "It's new",
        "Long ago",
        1,
        { expression: "0x00ff" },
        { expression: "x'00ff'" },
        "2026-02-03 10:15:00.25",
      ],
    ],
  },
});

// Its own table, without rows: no function that makes a shape is the same in two databases.
const mysqlPlaces = tableOf("places", {
  columns: [
    columnOf("places.id", typeOf("int"), { primary_key: true }),
    columnOf("places.spot", typeOf("point")),
    columnOf("places.area", typeOf("polygon"), { nullable: true }),
  ],
  indexes: [
    indexOf("i-spot", { name: "by_spot", method: "spatial", parts: [ascending("places.spot")] }),
  ],
});

const mysqlAuthors = tableOf("authors", {
  columns: [
    columnOf("authors.id", typeOf("int"), {
      primary_key: true,
      auto_increment: true,
      unsigned: true,
    }),
    columnOf("authors.group", typeOf("varchar", [40])),
    columnOf("authors.boss_id", typeOf("int"), { nullable: true, unsigned: true }),
  ],
  indexes: [indexOf("i-group", { kind: "unique", parts: [ascending("authors.group")] })],
  checks: [checkOf("k-group", null, "`group` <> ''")],
  records: { columns: ["authors.id", "authors.group"], rows: [[1, "first"]] },
});

/** Everything MySQL has of its own, with rows whose foreign keys all hold. */
export function mysqlHardCases(): Diagram {
  return diagramOf("mysql", {
    tables: [mysqlArticles, mysqlPlaces, mysqlAuthors],
    relationships: [
      relationshipOf("r-author", ["articles.author_id"], ["authors.id"], {
        name: "article_author",
        on_delete: "cascade",
      }),
      // A second way from an author to the articles, which SQL Server refuses.
      relationshipOf("r-editor", ["articles.editor_id"], ["authors.id"], {
        on_delete: "set_null",
      }),
      relationshipOf("r-boss", ["authors.boss_id"], ["authors.id"], { on_delete: "set_null" }),
    ],
  });
}
