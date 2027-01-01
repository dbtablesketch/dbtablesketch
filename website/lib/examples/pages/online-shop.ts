import type { ExamplePage } from "../example-pages";

export const onlineShopExample: ExamplePage = {
  id: "online-shop",
  title: "E-commerce Database Schema, ER Diagram",
  description:
    "An online shop's database in 18 tables: catalog, variants, orders, payments, coupons and stock. See the ER diagram and take the PostgreSQL or MySQL code.",
  heading: "Online shop database schema",
  intro:
    "The database behind a shop that sells products in several sizes or colors and ships them from more than one warehouse. It follows an order from the catalog to the payment and on to the parcel.",
  summary: "Catalog, orders, payments and stock, for a shop with more than one warehouse.",
  tableLines: {
    "shop.addresses": "Where orders go; a customer can have several",
    "shop.coupons": "Codes that take a percentage off an order",
    "shop.tags": "Words that products are found by",
    "stock.suppliers": "Who the goods come from",
    "stock.warehouses": "The places where goods are kept",
  },
  decisions: [
    {
      title: "Each order line keeps its price",
      reason:
        "Prices change. What the customer paid is in order_items, so a new price on the product variant leaves every old order as it was.",
      sql: ["unit_price numeric(10, 2) NOT NULL"],
    },
    {
      title: "An order only goes to the customer's own address",
      reason:
        "The foreign key has two columns, the address and the customer. An order with somebody else's address is refused by the database, not only by the app.",
      sql: [
        "ALTER TABLE shop.orders ADD CONSTRAINT orders_shipping_address_fkey FOREIGN KEY (shipping_address_id, customer_id) REFERENCES shop.addresses (id, customer_id);",
      ],
    },
    {
      title: "What was sold cannot be deleted",
      reason:
        "A customer with orders stays, and so does a variant that somebody has ordered. A coupon may go: its orders stay and only lose the link to it.",
      sql: [
        "ALTER TABLE shop.orders ADD FOREIGN KEY (customer_id) REFERENCES shop.customers (id) ON DELETE RESTRICT;",
        "ALTER TABLE shop.order_items ADD FOREIGN KEY (product_variant_id) REFERENCES shop.product_variants (id) ON DELETE RESTRICT;",
        "ALTER TABLE shop.orders ADD FOREIGN KEY (coupon_id) REFERENCES shop.coupons (id) ON DELETE SET NULL;",
      ],
    },
  ],
  sqlNotes: [
    "Products and tags are joined directly in the diagram. A database needs a table between them, which you add yourself: the SQL has a comment in that place.",
    "Three gaps are left in on purpose, to try the Issues panel on: reviews.customer_id has no index, shipment_events has no primary key, and deliveries.supplier_id points to no table.",
    "The MySQL text needs two changes before it runs: uuid() in place of gen_random_uuid(), and the unique key addresses_customer_id_id_key on id first and customer_id second, in the order of the foreign key that points to it.",
  ],
  relatedSearchPage: "sql-to-er-diagram",
};
