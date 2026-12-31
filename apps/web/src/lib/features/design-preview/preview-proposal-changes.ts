// What the made-up proposals of the design preview change (PR-03), so that each can be reviewed on its
// diagram: one adds, changes and removes, one is about a value that somebody changed since (PR-05.3), one
// does not fit any more (PR-05.2), and one was applied already.
import type { ColumnType, Operation } from "@dbtablesketch/core-protocol";

import type { ListedChanges } from "#lib/features/change-review/meant-changes.ts";
import type { ProposalPatch } from "#lib/server-api/proposals-client.ts";

import { previewChanges } from "./preview-change-operations.ts";

const varchar = (length: number): ColumnType => ({
  name: "varchar",
  params: [length],
  array_dims: 0,
});

const listed = (lists: Partial<ListedChanges> = {}): ListedChanges => ({
  added: [],
  changed: [],
  removed: [],
  schemas: { added: [], changed: [], removed: [] },
  ...lists,
});

const newIndex: Operation = {
  op: "index.add",
  table_id: "orders",
  index: {
    id: "orders_placed_at",
    name: "orders_placed_at",
    kind: "index",
    method: null,
    comment: "",
    parts: [{ column_id: "orders.placed_at", order: "asc" }],
  },
};

const patches: Record<string, ProposalPatch> = {
  "add-wishlists": { ops: previewChanges, first_changes: listed() },
  "split-names": {
    ops: [
      { op: "column.update", id: "users.name", set: { name: "first_name", type: varchar(60) } },
      {
        op: "column.add",
        table_id: "users",
        column: { id: "users.last_name", name: "last_name", type: varchar(60) },
      },
    ],
    first_changes: listed({
      changed: [
        { kind: "table", id: "users", name: "users", changes: [] },
        {
          kind: "column",
          id: "users.name",
          table_id: "users",
          name: "first_name",
          changes: [
            { field: "name", before: "name", after: "first_name" },
            { field: "type", before: varchar(80), after: varchar(60) },
          ],
        },
      ],
    }),
  },
  "keep-prices": {
    ops: [{ op: "column.update", id: "order_items.price_cents", set: { name: "price_cents" } }],
    first_changes: listed(),
  },
  "drop-reviews": { ops: [{ op: "table.delete", id: "reviews" }], first_changes: listed() },
  "rename-suppliers": {
    ops: [
      { op: "table.update", id: "suppliers", set: { name: "vendors" } },
      {
        op: "column.add",
        table_id: "supplier_contacts",
        column: { id: "supplier_contacts.email", name: "email", type: varchar(255) },
      },
    ],
    first_changes: listed({
      added: [
        {
          kind: "column",
          id: "supplier_contacts.email",
          table_id: "supplier_contacts",
          name: "email",
        },
      ],
      changed: [
        {
          kind: "table",
          id: "suppliers",
          name: "vendors",
          changes: [{ field: "name", before: "suppliers", after: "vendors" }],
        },
        { kind: "table", id: "supplier_contacts", name: "supplier_contacts", changes: [] },
      ],
    }),
  },
};

const otherPatch: ProposalPatch = { ops: [newIndex], first_changes: listed() };

export const previewProposalPatch = (proposalId: string): ProposalPatch =>
  Object.hasOwn(patches, proposalId) ? patches[proposalId]! : otherPatch;
