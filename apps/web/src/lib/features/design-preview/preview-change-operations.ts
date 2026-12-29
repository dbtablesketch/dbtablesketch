// The operations the design preview reviews (`?show=changes`), apart from what runs them, so the
// pixel comparison gives the real editor the same ones.
import type { ColumnType, Operation } from "@dbtablesketch/core-protocol";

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
