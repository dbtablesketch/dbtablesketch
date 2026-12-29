# Online shop

Database: SQLite

## Tables

### archived_orders

### audit_events

| Column | Type | Key |
| --- | --- | --- |
| id | `integer` | PK |
| occurred_at | `datetime` |  |
| actor_id | `text` |  |
| actor_kind | `varchar(16)` |  |
| entity_table | `varchar(64)` |  |
| entity_id | `text` |  |
| action | `varchar(16)` |  |
| before_values | `text` |  |
| after_values | `text` |  |
| ip_address | `text` |  |
| user_agent | `text` |  |
| request_id | `text` | UK |
| note | `text` |  |

### categories

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| name | `varchar(120)` |  |
| slug | `varchar(120)` | UK |

### coupons

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| code | `varchar(32)` | UK |
| kind | `text` |  |
| percent_off | `smallint` |  |
| expires_at | `datetime` |  |

### customer_loyalty_program_memberships

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| user_id | `text` |  |
| tier | `varchar(16)` |  |
| last_tier_change_notification_sent_at | `datetime` |  |

### order_items

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| order_id | `text` | FK -> orders.id |
| product_id | `text` | FK -> products.id |
| quantity | `integer` |  |
| price_cents | `integer` |  |

### orders

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| user_id | `text` | FK -> users.id |
| status | `varchar(32)` |  |
| total_cents | `integer` |  |
| note | `text` |  |
| placed_at | `datetime` |  |

### payments

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| order_id | `text` | FK -> orders.id |
| coupon_id | `text` | FK -> coupons.id |
| method | `text` |  |
| amount_cents | `integer` |  |
| paid_at | `datetime` |  |

### products

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| category_id | `text` | FK -> categories.id |
| name | `varchar(200)` |  |
| price_cents | `integer` |  |
| stock | `integer` |  |

### reviews

| Column | Type | Key |
| --- | --- | --- |
| product_id | `text` | FK -> products.id |
| user_id | `text` |  |
| rating | `smallint` |  |
| body | `text` |  |

### shipment_events

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| shipment_id | `text` | FK -> shipments.id |
| status | `text` |  |
| happened_at | `datetime` |  |

### shipments

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| order_id | `text` | FK -> orders.id |
| from_warehouse_id | `text` | FK -> warehouses.id |
| to_warehouse_id | `text` | FK -> warehouses.id |
| status | `text` |  |
| shipped_at | `datetime` |  |

### supplier_warehouses

| Column | Type | Key |
| --- | --- | --- |
| warehouse_id | `text` | PK, FK -> warehouses.id |
| supplier_id | `text` | PK, FK -> suppliers.id |
| lead_time_days | `smallint` |  |

### suppliers

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| name | `varchar(120)` |  |
| country | `char(2)` |  |

### user_profiles

| Column | Type | Key |
| --- | --- | --- |
| user_id | `text` | PK, FK -> users.id |
| display_name | `varchar(80)` |  |
| avatar_url | `text` |  |
| birthday | `date` |  |

### users

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
| email | `varchar(255)` | UK |
| name | `varchar(120)` |  |
| phone | `varchar(32)` |  |
| created_at | `datetime` |  |

### warehouses

| Column | Type | Key |
| --- | --- | --- |
| id | `text` | PK |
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
