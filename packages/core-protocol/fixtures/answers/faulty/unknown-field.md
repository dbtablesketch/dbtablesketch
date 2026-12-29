Here it is:

```json
{
  "version": 1,
  "ops": [
    {
      "op": "column.update",
      "id": "users.name",
      "set": {
        "name": "full_name"
      }
    },
    {
      "op": "column.update",
      "id": "users.phone",
      "set": {
        "required": true
      }
    }
  ]
}
```
