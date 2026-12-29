// What the text for a chat shows of the changes it may answer with (AI-10.2): one operation of each
// kind and a whole answer, all for one small schema. They are real: a test holds each to the
// contract, and the core runs each one on that schema (`fixtures/answers/explained/`).
import type { ColumnType } from "../generated/ColumnType";
import type { Dialect } from "../generated/Dialect";
import type { NewColumn } from "../generated/NewColumn";
import type { Operation } from "../operations";

import { choiceStyles, namedType, type ChoiceStyle } from "./examples";

/** A patch as an answer has it in a code block. */
export type AnswerPatch = { version: 1; ops: Operation[] };

/** An operation the text explains. */
export type AnswerOperation = {
  /** What it does, in words. */
  meaning: string;
  sample: Operation;
  /** The object's fields the sample does not show, or shows without a word, each with its meaning. */
  fields?: Record<string, string>;
};

/** The dialects whose tables and enums can be in a named schema. */
const dialectsWithSchemas: Dialect[] = ["postgresql", "sqlserver"];

const keyType = (dialect: Dialect): ColumnType =>
  namedType(dialect === "sqlite" ? "integer" : "bigint");

const textTypes: Record<Dialect, ColumnType> = {
  mysql: namedType("varchar", 255),
  mariadb: namedType("varchar", 255),
  postgresql: namedType("varchar", 255),
  sqlite: namedType("text"),
  sqlserver: namedType("nvarchar", 255),
};

const statusColumns: Record<ChoiceStyle, (textType: ColumnType) => Partial<NewColumn>> = {
  named_enum: () => ({ type: { enum_id: "id-of-order_status", array_dims: 0 } }),
  inline_enum: () => ({ type: { ...namedType("enum"), values: ["new", "paid"] } }),
  check: (textType) => ({ type: textType }),
};

/** The operations that make the schema the samples and the example are written for. */
export function answerExampleDiagram(dialect: Dialect): Operation[] {
  const key = keyType(dialect);
  const text = textTypes[dialect];
  const choiceStyle = choiceStyles[dialect];
  return [
    ...(dialectsWithSchemas.includes(dialect)
      ? [{ op: "schema.add", schema: { id: "id-of-archive", name: "archive" } } satisfies Operation]
      : []),
    ...(choiceStyle === "named_enum"
      ? [
          {
            op: "enum.add",
            enum: {
              id: "id-of-order_status",
              name: "order_status",
              values: [
                { name: "new", comment: "" },
                { name: "paid", comment: "" },
              ],
            },
          } satisfies Operation,
          { op: "enum.add", enum: { id: "id-of-currency", name: "currency" } } satisfies Operation,
        ]
      : []),
    {
      op: "table.add",
      table: {
        id: "id-of-customers",
        name: "customers",
        columns: [
          { id: "id-of-customers.id", name: "id", type: key, primary_key: true },
          { id: "id-of-customers.nickname", name: "nickname", type: text, nullable: true },
        ],
      },
      position: { x: 0, y: 0 },
    },
    {
      op: "table.add",
      table: {
        id: "id-of-orders",
        name: "orders",
        columns: [
          { id: "id-of-orders.id", name: "id", type: key, primary_key: true },
          { id: "id-of-orders.customer_id", name: "customer_id", type: key },
          { id: "id-of-orders.referrer_id", name: "referrer_id", type: key, nullable: true },
          { id: "id-of-orders.total", name: "total", type: namedType("decimal", 10, 2) },
          { id: "id-of-orders.status", name: "status", ...statusColumns[choiceStyle](text) },
        ],
        indexes: [
          {
            id: "id-of-orders_status_index",
            name: "orders_status_index",
            kind: "index",
            method: null,
            parts: [{ column_id: "id-of-orders.status", order: "asc" }],
            comment: "",
          },
        ],
        checks: [{ id: "id-of-total_check", name: "total_check", expression: "total > 0" }],
      },
      position: { x: 400, y: 0 },
    },
    {
      op: "relationship.add",
      relationship: {
        id: "id-of-orders-to-customers",
        kind: "many_to_one",
        from: { table_id: "id-of-orders", column_ids: ["id-of-orders.customer_id"] },
        to: { table_id: "id-of-customers", column_ids: ["id-of-customers.id"] },
      },
    },
    {
      op: "group.add",
      group: { id: "id-of-Shop", name: "Shop" },
      member_ids: ["id-of-customers"],
    },
    {
      op: "note.add",
      note: { id: "id-of-a-note", content: "Totals are without tax." },
      position: { x: 0, y: 600 },
    },
  ];
}

const deleteActions = '"cascade", "restrict", "set_null", "set_default", "no_action" or null';

const schemaOperations: AnswerOperation[] = [
  {
    meaning: "Adds a named schema",
    sample: { op: "schema.add", schema: { id: "new_billing", name: "billing" } },
  },
  {
    meaning: "Renames a schema",
    sample: { op: "schema.update", id: "id-of-archive", set: { name: "old" } },
  },
  {
    meaning: "Deletes a schema; its tables move to the default one",
    sample: { op: "schema.delete", id: "id-of-archive" },
  },
];

const enumOperations: AnswerOperation[] = [
  {
    meaning: "Adds an enum type",
    sample: {
      op: "enum.add",
      enum: { id: "new_channel", name: "channel", values: [{ name: "web", comment: "" }] },
    },
  },
  {
    meaning: 'Changes an enum\'s "name", "comment" or "values", which is always the whole list',
    sample: {
      op: "enum.update",
      id: "id-of-order_status",
      set: {
        values: [
          { name: "new", comment: "" },
          { name: "paid", comment: "" },
          { name: "sent", comment: "" },
        ],
      },
    },
  },
  {
    meaning: "Deletes an enum that no column uses any more",
    sample: { op: "enum.delete", id: "id-of-currency" },
  },
];

function tableOperations(dialect: Dialect): AnswerOperation[] {
  const schemaField: Record<string, string> = dialectsWithSchemas.includes(dialect)
    ? { schema_id: "the id of its named schema, or null for the default one" }
    : {};
  return [
    {
      meaning: "Adds a table with its columns",
      sample: {
        op: "table.add",
        table: {
          id: "new_tags",
          name: "tags",
          columns: [
            { id: "new_tags_id", name: "id", type: keyType(dialect), primary_key: true },
            { id: "new_tags_name", name: "name", type: textTypes[dialect] },
          ],
        },
      },
      fields: {
        comment: "what it is for",
        indexes: "a list, each as in index.add",
        checks: "a list, each as in check.add",
        group_id: "the id of the group it goes into",
        ...schemaField,
      },
    },
    {
      meaning: "Changes a table's own fields",
      sample: { op: "table.update", id: "id-of-orders", set: { name: "purchases" } },
      fields: { comment: "what it is for", ...schemaField },
    },
    {
      meaning: "Deletes a table with its relationships",
      sample: { op: "table.delete", id: "id-of-orders" },
    },
    {
      meaning: 'Adds a column; "index" is its place from 0, and without it the column goes last',
      sample: {
        op: "column.add",
        table_id: "id-of-orders",
        column: { id: "new_orders_note", name: "note", type: textTypes[dialect], nullable: true },
        index: 2,
      },
    },
    {
      meaning: "Changes a column, with any field of a column but its id",
      sample: {
        op: "column.update",
        id: "id-of-customers.nickname",
        set: { name: "display_name", nullable: false },
      },
    },
    {
      meaning: "Moves a column to another place in its table, from 0",
      sample: { op: "column.move", id: "id-of-orders.status", index: 1 },
    },
    {
      meaning: "Deletes a column with its relationships and its part of each index",
      sample: { op: "column.delete", id: "id-of-orders.referrer_id" },
    },
    {
      meaning: "Adds an index, always with all of these fields",
      sample: {
        op: "index.add",
        table_id: "id-of-orders",
        index: {
          id: "new_orders_index",
          name: null,
          kind: "unique",
          method: null,
          parts: [
            { column_id: "id-of-orders.customer_id", order: "asc" },
            { column_id: "id-of-orders.id", order: "desc" },
          ],
          comment: "",
        },
      },
      fields: {
        name: "null lets the app name it",
        kind: '"index", "unique" or "primary" (a primary key of several columns)',
      },
    },
    {
      meaning: 'Changes an index; "parts" is always the whole list',
      sample: { op: "index.update", id: "id-of-orders_status_index", set: { kind: "unique" } },
    },
    {
      meaning: "Deletes an index",
      sample: { op: "index.delete", id: "id-of-orders_status_index" },
    },
    {
      meaning: 'Adds a check to a table or a column, whose id is "parent_id"',
      sample: {
        op: "check.add",
        parent_id: "id-of-orders",
        check: { id: "new_orders_check", name: null, expression: "total < 100000" },
      },
    },
    {
      meaning: "Changes a check",
      sample: { op: "check.update", id: "id-of-total_check", set: { expression: "total >= 0" } },
    },
    { meaning: "Deletes a check", sample: { op: "check.delete", id: "id-of-total_check" } },
  ];
}

const otherOperations: AnswerOperation[] = [
  {
    meaning: 'Adds a relationship; "from" is the table with the foreign key',
    sample: {
      op: "relationship.add",
      relationship: {
        id: "new_orders_to_referrers",
        kind: "many_to_one",
        from: { table_id: "id-of-orders", column_ids: ["id-of-orders.referrer_id"] },
        to: { table_id: "id-of-customers", column_ids: ["id-of-customers.id"] },
        to_optional: true,
      },
    },
    fields: {
      kind: '"many_to_one", or "one_to_one" when the foreign key is unique; for many to many add a table between the two',
      name: "the constraint's name",
      to_optional: "true when the foreign key may be NULL",
      on_delete: deleteActions,
      on_update: "the same",
    },
  },
  {
    meaning:
      "Changes any of these fields of a relationship; for other columns delete it and add a new one",
    sample: {
      op: "relationship.update",
      id: "id-of-orders-to-customers",
      set: { on_delete: "cascade" },
    },
  },
  {
    meaning: "Turns a relationship around",
    sample: { op: "relationship.swap", id: "id-of-orders-to-customers" },
  },
  {
    meaning: "Deletes a relationship; the column stays",
    sample: { op: "relationship.delete", id: "id-of-orders-to-customers" },
  },
  {
    meaning:
      "Adds a group, a named frame around tables and notes; they leave the group they were in",
    sample: {
      op: "group.add",
      group: { id: "new_sales", name: "Sales" },
      member_ids: ["id-of-orders", "id-of-a-note"],
    },
  },
  {
    meaning: 'Changes a group\'s "name" or "comment"',
    sample: { op: "group.update", id: "id-of-Shop", set: { name: "Store" } },
  },
  {
    meaning:
      "Sets all tables and notes of a group: whatever you leave out leaves the group, so do not use it for a group with more that is not in this export",
    sample: {
      op: "group.set_members",
      id: "id-of-Shop",
      member_ids: ["id-of-customers", "id-of-orders"],
    },
  },
  {
    meaning: "Deletes a group and keeps its tables and notes",
    sample: { op: "group.delete", id: "id-of-Shop", members: "keep_members" },
  },
  {
    meaning: "Adds a sticky note",
    sample: {
      op: "note.add",
      note: { id: "new_note", content: "Orders are kept for ten years." },
    },
    fields: {
      color: '"yellow", "orange", "pink", "purple", "blue", "teal", "green" or "gray"',
    },
  },
  {
    meaning: 'Changes a note\'s "content", "name" or "color"',
    sample: { op: "note.update", id: "id-of-a-note", set: { content: "Totals are with tax." } },
  },
  { meaning: "Deletes a note", sample: { op: "note.delete", id: "id-of-a-note" } },
  {
    meaning: "Colors tables, groups and relationships, only when I ask for it",
    sample: { op: "objects.recolor", ids: ["id-of-orders"], color: "#3b82f6" },
  },
];

/**
 * What an answer may hold in this dialect. The contract has more: a chat needs no operation of the
 * canvas, and none that only does what others do.
 */
export function answerOperations(dialect: Dialect): AnswerOperation[] {
  return [
    ...tableOperations(dialect),
    ...otherOperations,
    ...(choiceStyles[dialect] === "named_enum" ? enumOperations : []),
    ...(dialectsWithSchemas.includes(dialect) ? schemaOperations : []),
  ];
}

/** The question of the example, and the patch that answers it. */
export const answerExampleQuestion =
  "Rename nickname to display_name, and add an invoice for each order.";

export function answerExamplePatch(dialect: Dialect): AnswerPatch {
  const key = keyType(dialect);
  return {
    version: 1,
    ops: [
      { op: "column.update", id: "id-of-customers.nickname", set: { name: "display_name" } },
      {
        op: "table.add",
        table: {
          id: "new_invoices",
          name: "invoices",
          columns: [
            {
              id: "new_invoices_id",
              name: "id",
              type: key,
              primary_key: true,
              auto_increment: true,
            },
            { id: "new_invoices_order_id", name: "order_id", type: key, unique: true },
          ],
        },
      },
      {
        op: "relationship.add",
        relationship: {
          id: "new_invoices_to_orders",
          kind: "one_to_one",
          from: { table_id: "new_invoices", column_ids: ["new_invoices_order_id"] },
          to: { table_id: "id-of-orders", column_ids: ["id-of-orders.id"] },
          on_delete: "cascade",
        },
      },
    ],
  };
}
