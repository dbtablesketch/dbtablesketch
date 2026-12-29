// The changes the design preview reviews (`?show=changes`): a patch for the online shop that adds,
// changes and removes something of most kinds and moves a table. A core tries it on the preview's
// own diagram, so what the review shows is what the core answers.
import type { ColumnType, Diagram, Operation } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";

import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";

const plainType = (name: string, ...params: number[]): ColumnType => ({
  name,
  params,
  array_dims: 0,
});

export const previewChanges: Operation[] = [
  {
    op: "enum.add",
    enum: {
      id: "wishlist_visibility",
      name: "wishlist_visibility",
      values: [
        { name: "private", comment: "" },
        { name: "shared", comment: "" },
      ],
    },
  },
  {
    op: "table.add",
    table: {
      id: "wishlists",
      name: "wishlists",
      columns: [
        { id: "wishlists.id", name: "id", type: plainType("uuid"), primary_key: true },
        { id: "wishlists.user_id", name: "user_id", type: plainType("uuid") },
        { id: "wishlists.product_id", name: "product_id", type: plainType("uuid") },
        {
          id: "wishlists.visibility",
          name: "visibility",
          type: { enum_id: "wishlist_visibility", array_dims: 0 },
        },
      ],
    },
  },
  {
    op: "relationship.add",
    relationship: {
      id: "wishlists.user_id->users.id",
      kind: "many_to_one",
      from: { table_id: "wishlists", column_ids: ["wishlists.user_id"] },
      to: { table_id: "users", column_ids: ["users.id"] },
      on_delete: "cascade",
    },
  },
  {
    op: "relationship.add",
    relationship: {
      id: "wishlists.product_id->products.id",
      kind: "many_to_one",
      from: { table_id: "wishlists", column_ids: ["wishlists.product_id"] },
      to: { table_id: "products", column_ids: ["products.id"] },
      on_delete: "cascade",
    },
  },
  {
    op: "note.add",
    note: { id: "note-wishlists", content: "A wishlist can be shared by its link." },
  },
  {
    op: "column.add",
    table_id: "users",
    column: {
      id: "users.last_seen_at",
      name: "last_seen_at",
      type: plainType("timestamptz"),
      nullable: true,
    },
  },
  {
    op: "column.update",
    id: "users.email",
    set: { name: "email_address", type: plainType("varchar", 320) },
  },
  { op: "column.delete", id: "users.phone" },
  { op: "column.update", id: "products.price_cents", set: { type: plainType("bigint") } },
  {
    op: "enum.update",
    id: "payment_method",
    set: {
      values: ["card", "bank_transfer", "wallet", "cash_on_delivery"].map((name) => ({
        name,
        comment: "",
      })),
    },
  },
  {
    op: "relationship.update",
    id: "orders.user_id->users.id",
    set: { on_delete: "cascade" },
  },
  { op: "group.update", id: "accounts", set: { name: "Customers" } },
  { op: "table.delete", id: "user_profiles" },
  { op: "table.delete", id: "archived_orders" },
  { op: "layout.move", moves: [{ id: "audit_events", x: -460, y: 300 }] },
];

/** The preview's diagram as it is now, and what the core says the changes do to it. */
export async function reviewPreviewChanges(
  diagram: PreviewDiagram,
  startSession: () => Promise<CoreSession>,
  gridStep: number | null,
): Promise<ReviewedPatch> {
  const base = previewDiagramBytes(diagram);
  const session = await startSession();
  try {
    await session.open(base, "dbtablesketch");
    return {
      base,
      answer: await session.reviewPatch({ ops: previewChanges, snap_step: gridStep }),
    };
  } finally {
    session.close();
  }
}

/** Makes the reviewed changes on the preview as one undo step. */
export function applyPreviewChanges(
  diagram: PreviewDiagram,
  { answer }: ReviewedPatch,
  undoLabel: string,
): void {
  const read = readDiagramFile(answer.bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  diagram.applyCode(
    previewObjectsFromDocument(read.diagram, allObjectIds(read.diagram)),
    undoLabel,
  );
}

function allObjectIds({ schema }: Diagram): string[] {
  return [
    ...schema.schemas,
    ...schema.enums,
    ...schema.tables,
    ...schema.relationships,
    ...schema.groups,
    ...schema.notes,
  ].map(({ id }) => id);
}
