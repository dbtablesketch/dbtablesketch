These two tables belong together, and the note says why.

```json
{
  "version": 1,
  "ops": [
    {
      "op": "note.add",
      "note": {
        "id": "new_note",
        "content": "What people did, kept for a year.",
        "color": "blue"
      }
    },
    {
      "op": "group.add",
      "group": {
        "id": "new_history",
        "name": "History"
      },
      "member_ids": [
        "audit_events",
        "archived_orders",
        "new_note"
      ]
    }
  ]
}
```
