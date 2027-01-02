// What goes out of a diagram and comes in again on each database (DR-08.7): its hard cases, the
// online shop, every action of a foreign key and every template of the start page. For tests.
import { readFileSync } from "node:fs";

import type { Diagram, ReferentialAction } from "@dbtablesketch/core-protocol";
import { encodeDocument } from "@dbtablesketch/core-protocol/conformance";

import { diagramTemplates } from "#lib/features/templates/diagram-templates.ts";

import type { TestedDialect } from "./database-under-test";
import { hardCases } from "./every-switch-cases";
import { diagramOfTables, everyDialect } from "./every-type-cases";
import { columnOf, relationshipOf, tableOf, typeOf } from "./sqlite-hard-cases";

export type WayRoundCase = {
  slug: string;
  dialect: TestedDialect;
  /** An encoded diagram; a template of another dialect is switched to this one first. */
  source: ArrayBuffer;
};

const referentialActions: readonly ReferentialAction[] = [
  "cascade",
  "restrict",
  "set_null",
  "set_default",
  "no_action",
];

/**
 * A table for each action on delete and on update, each with one foreign key to the same table, so
 * no change reaches a table in two ways.
 */
export function everyForeignKeyAction(dialect: TestedDialect): Diagram {
  const wholeNumber = typeOf(dialect === "postgresql" || dialect === "sqlite" ? "integer" : "int");
  const actions = (["on_delete", "on_update"] as const).flatMap((field) =>
    referentialActions.map((action) => ({ field, action, name: `${field}_${action}` })),
  );
  const owners = tableOf("owners", {
    columns: [columnOf("owners.id", wholeNumber, { primary_key: true })],
  });
  const tables = actions.map(({ name }) =>
    tableOf(name, {
      columns: [
        columnOf(`${name}.id`, wholeNumber, { primary_key: true }),
        columnOf(`${name}.owner_id`, wholeNumber, {
          nullable: true,
          default: { kind: "number", value: 1 },
        }),
      ],
    }),
  );
  const diagram = diagramOfTables(dialect, [owners, ...tables]);
  return {
    ...diagram,
    schema: {
      ...diagram.schema,
      relationships: actions.map(({ name, field, action }) =>
        relationshipOf(`r-${name}`, [`${name}.owner_id`], ["owners.id"], {
          name: `${name}_owner`,
          [field]: action,
        }),
      ),
    },
  };
}

function onlineShop(dialect: TestedDialect): ArrayBuffer {
  const file = new URL(
    `../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
    import.meta.url,
  );
  return new TextEncoder().encode(readFileSync(file, "utf8")).buffer as ArrayBuffer;
}

const templates = await Promise.all(
  diagramTemplates.map(async ({ id, loadDocument }) => ({
    name: `template_${id.replaceAll("-", "_")}`,
    source: new TextEncoder().encode(await loadDocument()).buffer as ArrayBuffer,
  })),
);

export const wayRoundCases: readonly WayRoundCase[] = everyDialect.flatMap((dialect) =>
  [
    ...hardCases[dialect].map((diagram, position) => ({
      name: `hard_cases_${position + 1}`,
      source: encodeDocument(diagram),
    })),
    { name: "foreign_key_actions", source: encodeDocument(everyForeignKeyAction(dialect)) },
    { name: "online_shop", source: onlineShop(dialect) },
    ...templates,
  ].map(({ name, source }) => ({ slug: `${name}_${dialect}`, dialect, source })),
);
