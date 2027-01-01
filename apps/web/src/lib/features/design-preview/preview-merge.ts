// What the design preview pretends to find in a linked file that changed elsewhere (PG-19): nothing
// that contradicts, some conflicts of every kind, 60 of them, or a file that cannot be merged.
import type { MergeConflict, MergeRefusal } from "#lib/features/diagrams/merge-view.ts";

import type { PreviewDiagramCopy } from "./preview-diagram.svelte.ts";

export type PreviewChangedFile =
  /** What was last read from the file is not known, so only the old choice is there (PG-19.1). */
  | { kind: "no_base" }
  | { kind: "refused"; refusal: MergeRefusal }
  | { kind: "mergeable"; mergedCount: number; conflicts: readonly MergeConflict[] };

const previewConflicts: readonly MergeConflict[] = [
  {
    type: "field",
    key: "orders.status/type",
    kindName: "Column",
    objectName: "orders.status",
    fieldName: "type",
    before: "varchar(20)",
    mine: "varchar(40)",
    other: "order_status",
  },
  {
    type: "field",
    key: "products/comment",
    kindName: "Table",
    objectName: "products",
    fieldName: "comment",
    before: "none",
    mine: "Everything that can be ordered.",
    other:
      "Everything that can be ordered, also what is no longer sold: an order keeps pointing at its product. See https://example.com/handbook/catalog/products-that-are-no-longer-sold-and-why-they-stay-in-this-table for the rules.",
  },
  {
    type: "delete",
    key: "wishlists",
    kindName: "Table",
    objectName: "wishlists",
    deletedBy: "mine",
    whatChanged: "2 new columns in it",
    changedNames: ["shared_with_email_address", "is_gift_list"],
  },
  {
    type: "delete",
    key: "archived_orders",
    kindName: "Table",
    objectName: "archived_orders",
    deletedBy: "other",
    whatChanged: "1 changed column in it",
    changedNames: ["archived_at"],
  },
  {
    type: "rule",
    key: "customer_communication_preferences_and_consent_history",
    kindName: "Table",
    objectName: "customer_communication_preferences_and_consent_history",
    reason: "Both together would give the table two primary keys.",
    mine: "column customer_id: primary key",
    other: "column consent_id: primary key",
  },
];

/** As many as nobody wants to answer one by one. */
const manyConflicts: readonly MergeConflict[] = Array.from({ length: 60 }, (_, index) => {
  const tableName = `sales_region_${String(index + 1).padStart(2, "0")}`;
  return {
    type: "field",
    key: `${tableName}.total/type`,
    kindName: "Column",
    objectName: `${tableName}.total`,
    fieldName: "type",
    before: "decimal(8,2)",
    mine: "decimal(10,2)",
    other: "decimal(12,4)",
  };
});

const refusals: readonly MergeRefusal[] = [
  "other_diagram",
  "newer_format",
  "unreadable",
  "other_is_locked",
  "my_code_has_errors",
  "other_code_has_errors",
];

/** What `?show=` pretends, with `&reason=` for a file that cannot be merged. */
export function previewChangedFile(show: string | null, reason: string | null): PreviewChangedFile {
  switch (show) {
    case "merge":
      return { kind: "mergeable", mergedCount: 3, conflicts: previewConflicts };
    case "merge-many":
      return { kind: "mergeable", mergedCount: 0, conflicts: manyConflicts };
    case "file-changed-status":
      return { kind: "mergeable", mergedCount: 3, conflicts: [] };
    case "merge-refused":
      return {
        kind: "refused",
        refusal: refusals.find((refusal) => refusal === reason) ?? "other_diagram",
      };
    default:
      return { kind: "no_base" };
  }
}

/** The diagram with the pretend changes of the file in it, so that Undo has something to take back. */
export function withPreviewFileChanges(diagram: PreviewDiagramCopy): PreviewDiagramCopy {
  const comments = new Map([
    ["orders", "One checkout of a customer"],
    ["order_items", "What was in an order"],
    ["payments", "Every attempt to pay, also a failed one"],
  ]);
  return {
    ...diagram,
    tables: diagram.tables.map((table) => ({
      ...table,
      comment: comments.get(table.id) ?? table.comment,
    })),
  };
}
