# Shop: every field

Database: PostgreSQL

## Tables

### profiles

| Column | Type | Key |
| --- | --- | --- |
| customer_id | `bigint` | PK, FK -> core.customers.id |

### tags

| Column | Type | Key |
| --- | --- | --- |
| name | `varchar(40)` | PK |

### core.customers

| Column | Type | Key |
| --- | --- | --- |
| id | `bigint` | PK |
| name | `varchar(120)` |  |
| tags | `text[]` |  |
| code | `char(8)` | UK |

### core.orders

| Column | Type | Key |
| --- | --- | --- |
| id | `bigint` | PK |
| line | `integer` | PK |
| customer_id | `bigint` | FK -> core.customers.id |
| status | `order_status` |  |
| total | `decimal(8, 2)` |  |
| paid | `boolean` |  |
| size | `enum('small', 'large')` |  |

## Relationships

- profiles.customer_id -> core.customers.id (one to one, on delete cascade, on update no action)
- core.customers.code -> tags.name (many to many, on delete set null, on update set default)
- orders_customer_fk: core.orders.customer_id -> core.customers.id (many to one, on delete restrict, on update cascade)

## Enums

- core.order_status: pending, shipped
