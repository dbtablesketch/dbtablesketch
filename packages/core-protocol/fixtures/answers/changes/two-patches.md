First the note:

```json
{
  "version": 1,
  "ops": [
    {
      "op": "note.add",
      "note": {
        "id": "new_note",
        "content": "A coupon can be used once."
      }
    }
  ]
}
```

Then the group around it, which needs the note from above:

```json
{
  "version": 1,
  "ops": [
    {
      "op": "group.add",
      "group": {
        "id": "new_payments",
        "name": "Payments"
      },
      "member_ids": [
        "payments",
        "new_note"
      ]
    }
  ]
}
```

That is all.
