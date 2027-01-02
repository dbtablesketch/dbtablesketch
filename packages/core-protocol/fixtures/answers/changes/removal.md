Nothing refers to `archived_orders`, so it can go. `users.phone` goes too; its data is lost when you change the database.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "table.delete",
      "id": "archived_orders"
    },
    {
      "op": "column.delete",
      "id": "users.phone"
    }
  ]
}
```
