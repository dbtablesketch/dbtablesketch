// The Online shop template is the full demo (TP-01.4): it has every kind of object a diagram can
// have. Each test names one, so a later change of the template cannot lose it unseen.
import type { Column, Diagram, Table } from "@dbtablesketch/core-protocol";
import { beforeAll, describe, expect, test } from "vitest";

import { issuesOfTemplate, readTemplate, templateWithId } from "./template-test-steps.ts";

let shop: Diagram;

beforeAll(async () => {
  shop = await readTemplate(templateWithId("online-shop"));
});

function tableNamed(name: string): Table {
  const table = shop.schema.tables.find((candidate) => candidate.name === name);
  if (!table) {
    throw new Error(`Online shop has no table ${name}`);
  }
  return table;
}

function columnNamed(tableName: string, columnName: string): Column {
  const column = tableNamed(tableName).columns.find(({ name }) => name === columnName);
  if (!column) {
    throw new Error(`${tableName} has no column ${columnName}`);
  }
  return column;
}

function relationshipsOfKind(kind: Diagram["schema"]["relationships"][number]["kind"]) {
  return shop.schema.relationships.filter((relationship) => relationship.kind === kind);
}

describe("the template Online shop", () => {
  test("TP-01.4 has tables in two schemas", () => {
    expect(shop.schema.schemas.map(({ name }) => name)).toEqual(["shop", "stock"]);
    for (const schema of shop.schema.schemas) {
      expect(shop.schema.tables.some((table) => table.schema_id === schema.id)).toBe(true);
    }
  });

  test("TP-01.4 has groups with tables in them", () => {
    expect(shop.schema.groups.length).toBeGreaterThan(1);
    for (const group of shop.schema.groups) {
      expect(shop.schema.tables.some((table) => table.group_id === group.id)).toBe(true);
    }
  });

  test("TP-01.4 has notes, and one says that the warnings are there on purpose", () => {
    const warningNote = shop.schema.notes.find(({ content }) => content.includes("on purpose"));

    expect(shop.schema.notes.length).toBeGreaterThan(1);
    expect(warningNote?.content).toContain("reviews.customer_id");
    expect(warningNote?.content).toContain("shipment_events");
    expect(warningNote?.content).toContain("deliveries.supplier_id");
  });

  test("TP-01.4 has enums with values, and columns that use each", () => {
    const usedEnumIds = shop.schema.tables.flatMap((table) =>
      table.columns.flatMap(({ type }) => ("enum_id" in type ? [type.enum_id] : [])),
    );

    expect(shop.schema.enums.length).toBeGreaterThan(0);
    for (const namedEnum of shop.schema.enums) {
      expect(namedEnum.values.length).toBeGreaterThan(1);
      expect(usedEnumIds).toContain(namedEnum.id);
    }
  });

  test("TP-01.4 has comments on tables and on columns", () => {
    expect(tableNamed("orders").comment).not.toBe("");
    expect(columnNamed("orders", "order_number").comment).not.toBe("");
  });

  test("TP-01.4 has tables in several colors", () => {
    expect(new Set(shop.schema.tables.map(({ color }) => color)).size).toBeGreaterThan(3);
  });

  test("TP-01.4 has defaults: a text, a number, a boolean and an expression", () => {
    expect(columnNamed("orders", "status").default).toEqual({ kind: "string", value: "pending" });
    expect(columnNamed("coupons", "percent_off").default).toEqual({ kind: "number", value: 10 });
    expect(columnNamed("customers", "is_active").default).toEqual({ kind: "boolean", value: true });
    expect(columnNamed("orders", "placed_at").default).toEqual({
      kind: "expression",
      value: "now()",
    });
  });

  test("TP-01.4 has a column that counts by itself", () => {
    expect(columnNamed("orders", "id")).toMatchObject({ primary_key: true, auto_increment: true });
  });

  test("TP-01.4 has an id that the database generates", () => {
    expect(columnNamed("customers", "public_id")).toMatchObject({
      type: { name: "uuid" },
      default: { kind: "expression", value: "gen_random_uuid()" },
    });
  });

  test("TP-01.4 has a unique index and an index on an expression", () => {
    expect(tableNamed("reviews").indexes).toContainEqual(
      expect.objectContaining({ name: "reviews_product_id_customer_id_key", kind: "unique" }),
    );
    expect(tableNamed("products").indexes).toContainEqual(
      expect.objectContaining({ parts: [{ expression: "lower(name)", order: "asc" }] }),
    );
  });

  test("TP-01.4 has a check on a column and one on a table", () => {
    expect(columnNamed("reviews", "rating").checks).toHaveLength(1);
    expect(tableNamed("coupons").checks).toHaveLength(1);
  });

  test("TP-01.4 has each kind of relationship", () => {
    expect(relationshipsOfKind("many_to_one")).not.toHaveLength(0);
    expect(relationshipsOfKind("one_to_one")).not.toHaveLength(0);
    expect(relationshipsOfKind("many_to_many")).not.toHaveLength(0);
  });

  test("TP-01.4 has a relationship from a table to itself", () => {
    const categoriesId = tableNamed("categories").id;

    expect(shop.schema.relationships).toContainEqual(
      expect.objectContaining({
        from: expect.objectContaining({ table_id: categoriesId }),
        to: expect.objectContaining({ table_id: categoriesId }),
      }),
    );
  });

  test("TP-01.4 has a relationship with two columns", () => {
    const relationship = shop.schema.relationships.find(({ from }) => from.column_ids.length === 2);

    expect(relationship?.from.table_id).toBe(tableNamed("orders").id);
    expect(relationship?.to.table_id).toBe(tableNamed("addresses").id);
    expect(relationship?.to.column_ids).toHaveLength(2);
  });

  test("TP-01.4 has sample data in every table", () => {
    for (const table of shop.schema.tables) {
      expect(table.records?.rows.length ?? 0, table.name).toBeGreaterThan(0);
    }
  });

  test("TP-01.4 has a collapsed table and a locked one", () => {
    expect(shop.layout.tables[tableNamed("suppliers").id]).toMatchObject({ collapsed: true });
    expect(shop.layout.tables[tableNamed("warehouses").id]).toMatchObject({ locked: true });
  });

  test("TP-01.4 has three warnings but no error in Issues", async () => {
    const { errors, warnings } = await issuesOfTemplate(templateWithId("online-shop"));

    expect(errors).toEqual([]);
    expect(warnings.map(({ message }) => message).sort()).toEqual([
      "shop.reviews.customer_id is a foreign key without an index",
      "stock.deliveries.supplier_id looks like a foreign key but has no relationship",
      "stock.shipment_events has no primary key",
    ]);
  });
});
