// A diagram as a switch from PostgreSQL leaves it, with what MySQL and MariaDB refuse (#1594): foreign
// keys whose pairs are in another order than the key they point to, checks that name the
// `AUTO_INCREMENT` column, and sample times with an offset.
import type {
  Check,
  Column,
  Diagram,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

function columnOf(id: string, typeName: string, settings: Partial<Column> = {}): Column {
  return {
    id,
    name: id.split(".")[1]!,
    type: { name: typeName, params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...settings,
  };
}

function checkOf(id: string, name: string | null, expression: string): Check {
  return { id, name, expression };
}

function keyOf(id: string, kind: Index["kind"], columnIds: string[]): Index {
  return {
    id,
    name: null,
    kind,
    method: null,
    parts: columnIds.map((columnId) => ({ column_id: columnId, order: "asc" })),
    comment: "",
  };
}

function tableOf(name: string, columns: Column[], settings: Partial<Table> = {}): Table {
  return {
    id: name,
    schema_id: null,
    name,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns,
    indexes: [],
    checks: [],
    records: null,
    ...settings,
  };
}

function foreignKeyOf(
  name: string,
  from: Relationship["from"],
  to: Relationship["to"],
): Relationship {
  return {
    ...blogDiagram().schema.relationships[0]!,
    id: name,
    name,
    from,
    to,
    on_delete: null,
    on_update: null,
  };
}

const counter: Partial<Column> = { primary_key: true, auto_increment: true };

export function mysqlRefusedCases(dialect: "mysql" | "mariadb"): Diagram {
  const diagram = blogDiagram();
  const members = tableOf(
    "members",
    [columnOf("members.project_id", "bigint"), columnOf("members.person_id", "bigint")],
    {
      indexes: [keyOf("members-key", "primary", ["members.project_id", "members.person_id"])],
      records: { columns: ["members.project_id", "members.person_id"], rows: [[1, 7]] },
    },
  );
  const addresses = tableOf(
    "addresses",
    [columnOf("addresses.id", "bigint", counter), columnOf("addresses.person_id", "bigint")],
    {
      indexes: [keyOf("addresses-key", "unique", ["addresses.person_id", "addresses.id"])],
      records: { columns: ["addresses.id", "addresses.person_id"], rows: [[3, 7]] },
    },
  );
  const tasks = tableOf(
    "tasks",
    [
      columnOf("tasks.id", "bigint", {
        ...counter,
        checks: [checkOf("k-id", null, "`ID` > 0")],
      }),
      columnOf("tasks.project_id", "bigint"),
      columnOf("tasks.person_id", "bigint"),
      columnOf("tasks.address_id", "bigint"),
      columnOf("tasks.parent_id", "bigint", {
        nullable: true,
        checks: [checkOf("k-parent", "tasks_parent", "parent_id > 0")],
      }),
      columnOf("tasks.title", "varchar", {
        type: { name: "varchar", params: [80], array_dims: 0 },
      }),
      columnOf("tasks.done_at", "datetime", { nullable: true }),
    ],
    {
      checks: [
        checkOf("k-own-parent", "tasks_not_its_own_parent", "parent_id <> id"),
        checkOf("k-qualified", null, "tasks.id < 1000000"),
        // Only a text here names the counter.
        checkOf("k-title", "tasks_title", "title <> 'id'"),
      ],
      records: {
        columns: [
          "tasks.id",
          "tasks.project_id",
          "tasks.person_id",
          "tasks.address_id",
          "tasks.title",
          "tasks.done_at",
        ],
        rows: [
          [1, 1, 7, 3, "2026-02-04 16:00:00+00", "2026-02-04 16:00:00+00"],
          [2, 1, 7, 3, "Second", "2026-01-01T01:30:00.5+05:30"],
          [3, 1, 7, 3, "Third", "2026-02-04 16:00:00"],
          [4, 1, 7, 3, "Fourth", null],
        ],
      },
    },
  );
  return {
    ...diagram,
    name: "Refused cases",
    dialect,
    schema: {
      ...diagram.schema,
      tables: [members, addresses, tasks],
      relationships: [
        foreignKeyOf(
          "tasks_member_fkey",
          { table_id: "tasks", column_ids: ["tasks.person_id", "tasks.project_id"] },
          { table_id: "members", column_ids: ["members.person_id", "members.project_id"] },
        ),
        foreignKeyOf(
          "tasks_address_fkey",
          { table_id: "tasks", column_ids: ["tasks.address_id", "tasks.person_id"] },
          { table_id: "addresses", column_ids: ["addresses.id", "addresses.person_id"] },
        ),
      ],
    },
    layout: {
      ...diagram.layout,
      tables: Object.fromEntries(
        ["members", "addresses", "tasks"].map((tableId, position) => [
          tableId,
          { x: position * 320, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
    },
  };
}
