# Online shop

Database: MySQL

## Tables

### archived_orders

### audit_events

| Column | Type | Key |
| --- | --- | --- |
| id | `bigint` | PK |
| occurred_at | `datetime` |  |
| actor_id | `char(36)` |  |
| actor_kind | `varchar(16)` |  |
| entity_table | `varchar(64)` |  |
| entity_id | `char(36)` |  |
| action | `varchar(16)` |  |
| before_values | `json` |  |
| after_values | `json` |  |
| ip_address | `varchar(45)` |  |
| user_agent | `text` |  |
| request_id | `char(36)` | UK |
| note | `text` |  |

### categories

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| name | `varchar(120)` |  |
| slug | `varchar(120)` | UK |

### coupons

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| code | `varchar(32)` | UK |
| kind | `enum` |  |
| percent_off | `smallint` |  |
| expires_at | `datetime` |  |

### customer_loyalty_program_memberships

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| user_id | `char(36)` |  |
| tier | `varchar(16)` |  |
| last_tier_change_notification_sent_at | `datetime` |  |

### order_items

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| order_id | `char(36)` | FK -> orders.id |
| product_id | `char(36)` | FK -> products.id |
| quantity | `int` |  |
| price_cents | `int` |  |

### orders

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| user_id | `char(36)` | FK -> users.id |
| status | `varchar(32)` |  |
| total_cents | `int` |  |
| note | `text` |  |
| placed_at | `datetime` |  |

### payments

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| order_id | `char(36)` | FK -> orders.id |
| coupon_id | `char(36)` | FK -> coupons.id |
| method | `enum('card', 'bank_transfer', 'wallet')` |  |
| amount_cents | `int` |  |
| paid_at | `datetime` |  |

### products

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| category_id | `char(36)` | FK -> categories.id |
| name | `varchar(200)` |  |
| price_cents | `int` |  |
| stock | `int` |  |

### reviews

| Column | Type | Key |
| --- | --- | --- |
| product_id | `char(36)` | FK -> products.id |
| user_id | `char(36)` |  |
| rating | `smallint` |  |
| body | `text` |  |

### shipment_events

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| shipment_id | `char(36)` | FK -> shipments.id |
| status | `enum('pending', 'packed', 'shipped', 'delivered', 'returned')` |  |
| happened_at | `datetime` |  |

### shipments

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| order_id | `char(36)` | FK -> orders.id |
| from_warehouse_id | `char(36)` | FK -> warehouses.id |
| to_warehouse_id | `char(36)` | FK -> warehouses.id |
| status | `enum('pending', 'packed', 'shipped', 'delivered', 'returned')` |  |
| shipped_at | `datetime` |  |

### supplier_warehouses

| Column | Type | Key |
| --- | --- | --- |
| warehouse_id | `char(36)` | PK, FK -> warehouses.id |
| supplier_id | `char(36)` | PK, FK -> suppliers.id |
| lead_time_days | `smallint` |  |

### suppliers

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| name | `varchar(120)` |  |
| country | `char(2)` |  |

### user_profiles

| Column | Type | Key |
| --- | --- | --- |
| user_id | `char(36)` | PK, FK -> users.id |
| display_name | `varchar(80)` |  |
| avatar_url | `text` |  |
| birthday | `date` |  |

### users

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
| email | `varchar(255)` | UK |
| name | `varchar(120)` |  |
| phone | `varchar(32)` |  |
| created_at | `datetime` |  |

### warehouses

| Column | Type | Key |
| --- | --- | --- |
| id | `char(36)` | PK |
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
