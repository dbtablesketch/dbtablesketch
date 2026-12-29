# Online shop

Database: SQL Server

## Tables

### archived_orders

### audit_events

| Column | Type | Key |
| --- | --- | --- |
| id | `bigint` | PK |
| occurred_at | `datetimeoffset` |  |
| actor_id | `uniqueidentifier` |  |
| actor_kind | `nvarchar(16)` |  |
| entity_table | `nvarchar(64)` |  |
| entity_id | `uniqueidentifier` |  |
| action | `nvarchar(16)` |  |
| before_values | `nvarchar(max)` |  |
| after_values | `nvarchar(max)` |  |
| ip_address | `nvarchar(45)` |  |
| user_agent | `nvarchar(max)` |  |
| request_id | `uniqueidentifier` | UK |
| note | `nvarchar(max)` |  |

### categories

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| name | `nvarchar(120)` |  |
| slug | `nvarchar(120)` | UK |

### coupons

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| code | `nvarchar(32)` | UK |
| kind | `nvarchar(255)` |  |
| percent_off | `smallint` |  |
| expires_at | `datetimeoffset` |  |

### customer_loyalty_program_memberships

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| user_id | `uniqueidentifier` |  |
| tier | `nvarchar(16)` |  |
| last_tier_change_notification_sent_at | `datetimeoffset` |  |

### order_items

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| order_id | `uniqueidentifier` | FK -> orders.id |
| product_id | `uniqueidentifier` | FK -> products.id |
| quantity | `int` |  |
| price_cents | `int` |  |

### orders

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| user_id | `uniqueidentifier` | FK -> users.id |
| status | `nvarchar(32)` |  |
| total_cents | `int` |  |
| note | `nvarchar(max)` |  |
| placed_at | `datetimeoffset` |  |

### payments

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| order_id | `uniqueidentifier` | FK -> orders.id |
| coupon_id | `uniqueidentifier` | FK -> coupons.id |
| method | `nvarchar(255)` |  |
| amount_cents | `int` |  |
| paid_at | `datetimeoffset` |  |

### products

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| category_id | `uniqueidentifier` | FK -> categories.id |
| name | `nvarchar(200)` |  |
| price_cents | `int` |  |
| stock | `int` |  |

### reviews

| Column | Type | Key |
| --- | --- | --- |
| product_id | `uniqueidentifier` | FK -> products.id |
| user_id | `uniqueidentifier` |  |
| rating | `smallint` |  |
| body | `nvarchar(max)` |  |

### shipment_events

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| shipment_id | `uniqueidentifier` | FK -> shipments.id |
| status | `nvarchar(255)` |  |
| happened_at | `datetimeoffset` |  |

### shipments

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| order_id | `uniqueidentifier` | FK -> orders.id |
| from_warehouse_id | `uniqueidentifier` | FK -> warehouses.id |
| to_warehouse_id | `uniqueidentifier` | FK -> warehouses.id |
| status | `nvarchar(255)` |  |
| shipped_at | `datetimeoffset` |  |

### supplier_warehouses

| Column | Type | Key |
| --- | --- | --- |
| warehouse_id | `uniqueidentifier` | PK, FK -> warehouses.id |
| supplier_id | `uniqueidentifier` | PK, FK -> suppliers.id |
| lead_time_days | `smallint` |  |

### suppliers

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| name | `nvarchar(120)` |  |
| country | `nchar(2)` |  |

### user_profiles

| Column | Type | Key |
| --- | --- | --- |
| user_id | `uniqueidentifier` | PK, FK -> users.id |
| display_name | `nvarchar(80)` |  |
| avatar_url | `nvarchar(max)` |  |
| birthday | `date` |  |

### users

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| email | `nvarchar(255)` | UK |
| name | `nvarchar(120)` |  |
| phone | `nvarchar(32)` |  |
| created_at | `datetimeoffset` |  |

### warehouses

| Column | Type | Key |
| --- | --- | --- |
| id | `uniqueidentifier` | PK |
| code | `nvarchar(16)` | UK |
| city | `nvarchar(120)` |  |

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
