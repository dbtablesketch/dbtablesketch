The first change is fine, the second table is not there.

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
      "op": "table.update",
      "id": "carts",
      "set": {
        "name": "baskets"
      }
    }
  ]
}
```
