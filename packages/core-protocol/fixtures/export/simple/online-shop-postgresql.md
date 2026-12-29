# Online shop

Database: PostgreSQL

## Tables

### archived_orders

### audit_events

| Column | Type | Key |
| --- | --- | --- |
| id | `bigint` | PK |
| occurred_at | `timestamptz` |  |
| actor_id | `uuid` |  |
| actor_kind | `varchar(16)` |  |
| entity_table | `varchar(64)` |  |
| entity_id | `uuid` |  |
| action | `varchar(16)` |  |
| before_values | `jsonb` |  |
| after_values | `jsonb` |  |
| ip_address | `inet` |  |
| user_agent | `text` |  |
| request_id | `uuid` | UK |
| note | `text` |  |

### categories

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| name | `varchar(120)` |  |
| slug | `varchar(120)` | UK |

### coupons

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| code | `varchar(32)` | UK |
| kind | `coupon_kind` |  |
| percent_off | `smallint` |  |
| expires_at | `timestamptz` |  |

### customer_loyalty_program_memberships

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| user_id | `uuid` |  |
| tier | `varchar(16)` |  |
| last_tier_change_notification_sent_at | `timestamptz` |  |

### order_items

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| order_id | `uuid` | FK -> orders.id |
| product_id | `uuid` | FK -> products.id |
| quantity | `integer` |  |
| price_cents | `integer` |  |

### orders

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| user_id | `uuid` | FK -> users.id |
| status | `varchar(32)` |  |
| total_cents | `integer` |  |
| note | `text` |  |
| placed_at | `timestamptz` |  |

### payments

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| order_id | `uuid` | FK -> orders.id |
| coupon_id | `uuid` | FK -> coupons.id |
| method | `payment_method` |  |
| amount_cents | `integer` |  |
| paid_at | `timestamptz` |  |

### products

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| category_id | `uuid` | FK -> categories.id |
| name | `varchar(200)` |  |
| price_cents | `integer` |  |
| stock | `integer` |  |

### reviews

| Column | Type | Key |
| --- | --- | --- |
| product_id | `uuid` | FK -> products.id |
| user_id | `uuid` |  |
| rating | `smallint` |  |
| body | `text` |  |

### shipment_events

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| shipment_id | `uuid` | FK -> shipments.id |
| status | `fulfillment_status` |  |
| happened_at | `timestamptz` |  |

### shipments

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| order_id | `uuid` | FK -> orders.id |
| from_warehouse_id | `uuid` | FK -> warehouses.id |
| to_warehouse_id | `uuid` | FK -> warehouses.id |
| status | `fulfillment_status` |  |
| shipped_at | `timestamptz` |  |

### supplier_warehouses

| Column | Type | Key |
| --- | --- | --- |
| warehouse_id | `uuid` | PK, FK -> warehouses.id |
| supplier_id | `uuid` | PK, FK -> suppliers.id |
| lead_time_days | `smallint` |  |

### suppliers

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| name | `varchar(120)` |  |
| country | `char(2)` |  |

### user_profiles

| Column | Type | Key |
| --- | --- | --- |
| user_id | `uuid` | PK, FK -> users.id |
| display_name | `varchar(80)` |  |
| avatar_url | `text` |  |
| birthday | `date` |  |

### users

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| email | `varchar(255)` | UK |
| name | `varchar(120)` |  |
| phone | `varchar(32)` |  |
| created_at | `timestamptz` |  |

### warehouses

| Column | Type | Key |
| --- | --- | --- |
| id | `uuid` | PK |
| code | `varchar(16)` | UK |
| city | `varchar(120)` |  |

## Relationships

- order_items.order_id -> orders.id (many to one, on delete cascade)
- order_items.product_id -> products.id (many to one, on delete restrict)
- orders.user_id -> users.id (many to one, on delete restrict)
- payments.coupon_id -> coupons.id (many to one, on delete set null)
- payments.order_id -> orders.id (many to one, on delete restrict)
- products.category_id -> categories.id (many to one, on delete set null)
- reviews.product_id -> products.id (many to one)
- shipment_events.shipment_id -> shipments.id (many to one, on delete cascade)
- shipments.from_warehouse_id -> warehouses.id (many to one, on delete restrict)
- shipments.order_id -> orders.id (many to one, on delete cascade, on update cascade)
- shipments.to_warehouse_id -> warehouses.id (many to one, on delete set null)
- supplier_warehouses.supplier_id -> suppliers.id (many to one, on delete cascade)
- supplier_warehouses.warehouse_id -> warehouses.id (many to one, on delete cascade)
- user_profiles.user_id -> users.id (one to one, on delete cascade)

## Enums

- coupon_kind
- fulfillment_status: pending, packed, shipped, delivered, returned
- payment_method: card, bank_transfer, wallet
