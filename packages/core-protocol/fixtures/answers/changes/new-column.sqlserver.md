`orders` gets a column that says where an order came from. Orders that are there count as `web`.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "column.add",
      "table_id": "orders",
      "column": {
        "id": "new_orders_channel",
        "name": "channel",
        "type": {
          "name": "nvarchar",
          "params": [
            120
          ],
          "array_dims": 0
        },
        "checks": [
          {
            "id": "new_orders_channel_check",
            "name": null,
            "expression": "channel IN ('web', 'shop')"
          }
        ],
        "default": {
          "kind": "string",
          "value": "web"
        }
      }
    }
  ]
}
```
