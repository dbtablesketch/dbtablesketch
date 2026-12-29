I rename the table and its column. Relationships keep pointing at them.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "table.update",
      "id": "users",
      "set": {
        "name": "customers"
      }
    },
    {
      "op": "column.update",
      "id": "users.name",
      "set": {
        "name": "full_name"
      }
    }
  ]
}
```
