`orders` gets a column that says where an order came from. Orders that are there count as `web`.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "enum.add",
      "enum": {
        "id": "new_order_channel",
        "name": "order_channel",
        "values": [
          {
            "name": "web",
            "comment": ""
          },
          {
            "name": "shop",
            "comment": ""
          }
        ]
      }
    },
    {
      "op": "column.add",
      "table_id": "orders",
      "column": {
        "id": "new_orders_channel",
        "name": "channel",
        "type": {
          "enum_id": "new_order_channel",
          "array_dims": 0
        },
        "default": {
          "kind": "string",
          "value": "web"
        }
      }
    }
  ]
}
```
